// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

// Live plays a frozen track's freeze audio in place of its devices, so its
// listener reads silence while the track sounds.

import { describe, expect, it } from "vitest";
import { readOneTrack } from "../../../read-track.ts";
import {
  listenerOf,
  MAIN,
  setupListenerTracks,
  T0,
  T1,
} from "./listener-fixtures.ts";

const NOT_MEASURED =
  "rozen track can't be measured, since Live plays its freeze audio in place of the devices; ask the user to unfreeze it.";

const main = { path: MAIN, id: "main", listener: listenerOf() };
const heard = { path: T0, id: "a", name: "A", listener: listenerOf() };
const frozen = {
  path: T1,
  id: "b",
  name: "B",
  frozen: true,
  listener: listenerOf({ lufs: -100 }),
};

const audioOf = (args: object): string =>
  String(readOneTrack({ include: ["audio-analysis"], ...args }).audioAnalysis);

describe("readOneTrack include audio-analysis with a frozen track", () => {
  it.each([
    ["a listener", frozen],
    ["no listener", { ...frozen, listener: undefined }],
  ])("says so in place of a reading, with %s on it", (_, track) => {
    setupListenerTracks([track]);

    expect(audioOf({ path: "t1" })).toBe(`A f${NOT_MEASURED}`);
  });

  it("says so for a frozen reference", () => {
    setupListenerTracks([main, frozen]);

    const audio = audioOf({ path: "mt", analysisReference: "t1" });

    expect(audio).toContain(`Reference t1: a f${NOT_MEASURED}`);
    expect(audio).not.toContain("vs reference");
  });

  it("says a mix's shares leave it out because it is frozen", () => {
    setupListenerTracks([main, heard, frozen]);

    const audio = audioOf({ path: "mt" });

    expect(audio).toContain("sub A 100%");
    expect(audio).toContain(
      "Not counted (frozen, so it can't be measured): B.",
    );
  });
});
