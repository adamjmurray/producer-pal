// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import { readOneTrack } from "../../../read-track.ts";
import { LISTENER_BANDS } from "../../../helpers/audio/listener-reading.ts";
import { listenerOf, setupListenerTracks } from "./listener-fixtures.ts";

const MAIN = String(livePath.masterTrack());
const T0 = String(livePath.track(0));
const T1 = String(livePath.track(1));
const T2 = String(livePath.track(2));
const T3 = String(livePath.track(3));

type Tracks = Parameters<typeof setupListenerTracks>[0];

// The shares line of a read.
function sharesOf(path: string, tracks: Tracks): string | undefined {
  setupListenerTracks(tracks);

  return String(readOneTrack({ path, include: ["audio"] }).audio)
    .split("\n")
    .find((line) => line.startsWith("Tracks behind"));
}

// The line with the same shares in every band.
function sharesLine(text: string, unheard = ""): string {
  const bands = LISTENER_BANDS.map((band) => `${band} ${text}`);

  return `Tracks behind each band (after fader and pan): ${bands.join(" | ")}.${unheard}`;
}

const main = { path: MAIN, id: "main", listener: listenerOf() };

describe("readOneTrack include audio, the tracks a mix hears", () => {
  it.each([
    ["silenced by another track's solo", { soloedOut: true }],
    ["muted", { mute: true }],
  ])("leaves out a track %s from the main track's shares", (_, state) => {
    expect(
      sharesOf("mt", [
        main,
        { path: T0, id: "a", name: "A", listener: listenerOf() },
        { path: T1, id: "b", name: "B", listener: listenerOf(), ...state },
      ]),
    ).toBe(sharesLine("A 100%"));
  });

  it("keeps only the soloed track when it sits in a group", () => {
    expect(
      sharesOf("mt", [
        main,
        { path: T0, id: "bus", name: "Bus", group: true },
        {
          path: T1,
          id: "in",
          name: "In",
          groupId: "bus",
          listener: listenerOf(),
        },
        {
          path: T2,
          id: "beside",
          name: "Beside",
          groupId: "bus",
          soloedOut: true,
          listener: listenerOf(),
        },
        {
          path: T3,
          id: "out",
          name: "Out",
          soloedOut: true,
          listener: listenerOf(),
        },
      ]),
    ).toBe(sharesLine("In 100%"));
  });

  it("leaves out a track when a group between it and the mix is silenced", () => {
    expect(
      sharesOf("t0", [
        { path: T0, id: "bus", group: true, listener: listenerOf() },
        { path: T1, id: "sub", group: true, groupId: "bus", soloedOut: true },
        {
          path: T2,
          id: "in",
          name: "In",
          groupId: "sub",
          listener: listenerOf(),
        },
        {
          path: T3,
          id: "kept",
          name: "Kept",
          groupId: "bus",
          listener: listenerOf(),
        },
      ]),
    ).toBe(sharesLine("Kept 100%"));
  });

  it("leaves out a group's track beside the soloed one", () => {
    expect(
      sharesOf("t0", [
        { path: T0, id: "bus", group: true, listener: listenerOf() },
        {
          path: T1,
          id: "in",
          name: "In",
          groupId: "bus",
          listener: listenerOf(),
        },
        {
          path: T2,
          id: "beside",
          name: "Beside",
          groupId: "bus",
          soloedOut: true,
          listener: listenerOf(),
        },
      ]),
    ).toBe(sharesLine("In 100%"));
  });

  it("gives a group no shares when a track outside it is soloed", () => {
    expect(
      sharesOf("t0", [
        {
          path: T0,
          id: "bus",
          group: true,
          soloedOut: true,
          listener: listenerOf(),
        },
        {
          path: T1,
          id: "in",
          groupId: "bus",
          soloedOut: true,
          listener: listenerOf(),
        },
        { path: T2, id: "out", listener: listenerOf() },
      ]),
    ).toBeUndefined();
  });

  it("counts a group with no listener through its members", () => {
    expect(
      sharesOf("mt", [
        main,
        { path: T0, id: "drums", name: "Drums", group: true },
        {
          path: T1,
          id: "kick",
          name: "Kick",
          groupId: "drums",
          listener: listenerOf(),
        },
        {
          path: T2,
          id: "snare",
          name: "Snare",
          groupId: "drums",
          listener: listenerOf(),
        },
      ]),
    ).toBe(sharesLine("Kick 50%, Snare 50%"));
  });

  it("names the member it couldn't count, not the group with no listener", () => {
    expect(
      sharesOf("mt", [
        main,
        { path: T0, id: "drums", name: "Drums", group: true },
        {
          path: T1,
          id: "kick",
          name: "Kick",
          groupId: "drums",
          listener: listenerOf(),
        },
        { path: T2, id: "snare", name: "Snare", groupId: "drums" },
      ]),
    ).toBe(sharesLine("Kick 100%", " Not counted (nothing measured): Snare."));
  });

  it("counts a sub-group with no listener through its members in a group's read", () => {
    expect(
      sharesOf("t0", [
        { path: T0, id: "bus", group: true, listener: listenerOf() },
        { path: T1, id: "sub", name: "Sub", group: true, groupId: "bus" },
        {
          path: T2,
          id: "hat",
          name: "Hat",
          groupId: "sub",
          listener: listenerOf(),
        },
      ]),
    ).toBe(sharesLine("Hat 100%"));
  });
});
