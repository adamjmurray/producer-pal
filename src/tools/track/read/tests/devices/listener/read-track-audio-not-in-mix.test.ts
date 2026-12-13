// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import { readOneTrack } from "../../../read-track.ts";
import { listenerOf, setupListenerTracks } from "./listener-fixtures.ts";

const T0 = String(livePath.track(0));
const T1 = String(livePath.track(1));
const T2 = String(livePath.track(2));

const AFTER =
  ". A listener hears it before the mute, so these numbers aren't what the mix gets from it.";

function firstLine(args: Record<string, unknown>): string {
  return String(readOneTrack({ include: ["audio"], ...args }).audio).split(
    "\n",
  )[0] as string;
}

describe("readOneTrack include audio on a track the mix doesn't hear", () => {
  it("says a muted track isn't in the mix", () => {
    setupListenerTracks([
      { path: T0, id: "t0", mute: true, listener: listenerOf() },
    ]);

    expect(firstLine({ trackIndex: 0 })).toBe(
      `Not in the mix right now: this track is muted${AFTER}`,
    );
  });

  it("names the muted group a track sits in, however deep", () => {
    setupListenerTracks([
      { path: T0, id: "outer", name: "Drums", mute: true },
      { path: T1, id: "inner", name: "Kit", groupId: "outer" },
      { path: T2, id: "t2", groupId: "inner", listener: listenerOf() },
    ]);

    expect(firstLine({ trackIndex: 2 })).toBe(
      `Not in the mix right now: its group "Drums" is muted${AFTER}`,
    );
  });

  it.each([
    ["the track", { soloedOut: true }, {}],
    ["its group", {}, { soloedOut: true }],
  ])("says when another track is soloed, on %s", (_, own, group) => {
    setupListenerTracks([
      { path: T0, id: "bus", ...group },
      { path: T1, id: "t1", groupId: "bus", listener: listenerOf(), ...own },
    ]);

    expect(firstLine({ trackIndex: 1 })).toBe(
      `Not in the mix right now: another track is soloed${AFTER}`,
    );
  });

  it("marks a reading with nothing measured yet", () => {
    setupListenerTracks([
      {
        path: T0,
        id: "t0",
        mute: true,
        listener: () => ({
          success: true,
          listener: true,
          range: [1, 1],
          measuredBars: "",
          allBars: "",
        }),
      },
    ]);

    expect(firstLine({ trackIndex: 0 })).toMatch(/^Not in the mix right now/);
  });

  it("leaves the main track and a track with no listener unmarked", () => {
    setupListenerTracks([
      {
        path: String(livePath.masterTrack()),
        id: "main",
        mute: true,
        listener: listenerOf(),
      },
      { path: T0, id: "t0", mute: true },
    ]);

    expect(firstLine({ path: "mt" })).toMatch(/^bars 1-4 /);
    expect(firstLine({ trackIndex: 0 })).toMatch(/^No listener on this track/);
  });
});
