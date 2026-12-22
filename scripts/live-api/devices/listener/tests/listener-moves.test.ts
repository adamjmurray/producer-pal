// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import {
  type Rig,
  loadListener,
  oneSecond,
  read,
} from "./listener-rig-test-helpers.ts";

const HOME = "live_set tracks 0";
const OTHER = "live_set tracks 3";

// Plays bars 1-2 on the first track.
function heardTwoBars(): Rig {
  const rig = loadListener();

  rig.setSums(oneSecond(0.01, 0.5));
  rig.playing(true);
  rig.at(4);
  rig.at(8);

  return rig;
}

describe("listener.js moved to another track", () => {
  it("reads none of the old track's bars, and says it moved", () => {
    const rig = heardTwoBars();

    rig.playing(false);
    rig.move(OTHER, -1);

    expect(read(rig)).toStrictEqual({
      success: true,
      listener: true,
      range: [1, 1],
      measuredBars: "",
      allBars: "",
      slots: [],
      moved: true,
    });
    expect(read(rig, { from: 1, to: 2 }).measuredBars).toBe("");
  });

  it("leaves out the bar it moved in, and reads the bars after it", () => {
    const rig = heardTwoBars();

    rig.at(10);
    rig.move(OTHER, -1);
    rig.at(12);
    rig.at(16);

    expect(read(rig)).toStrictEqual(
      expect.objectContaining({ allBars: "4", measuredBars: "4", moved: true }),
    );

    // Nor does the bar it moved in count for the old track.
    rig.playing(false);
    rig.move(HOME, -1);

    expect(read(rig).allBars).toBe("1-2");
  });

  it("leaves out a bar it left and came back in, when asked in between", () => {
    const rig = heardTwoBars();

    rig.move(OTHER, -1);
    read(rig);
    rig.move(HOME, -1);
    rig.at(12);
    rig.at(16);

    expect(read(rig).allBars).toBe("1-2, 4");
  });

  it("leaves out the bar it moved in when the transport stops in it", () => {
    const rig = heardTwoBars();

    rig.at(10);
    rig.move(OTHER, -1);
    rig.playing(false);

    expect(read(rig).allBars).toBe("");
  });

  it("files a bar under the track it was heard on when its store waits past a move", () => {
    const rig = heardTwoBars();

    rig.holdReads();
    rig.at(12);
    rig.move(OTHER, -1);
    expect(read(rig).allBars).toBe("");
    rig.elapse();

    expect(read(rig).allBars).toBe("");

    rig.move(HOME, -1);

    expect(read(rig).allBars).toBe("1-3");
  });

  it("replaces another track's bar however little of it was heard here", () => {
    const rig = loadListener();

    // Bar 1 heard for 5 s on the old track, at a slow tempo's length.
    rig.setSums(oneSecond(0.01, 0.5).with(0, 5 * 48000));
    rig.playing(true);
    rig.at(4);
    rig.playing(false);
    rig.move(OTHER, -1);
    rig.at(0);
    rig.setSums(oneSecond(0.01, 0.5));
    rig.playing(true);
    rig.at(4);

    expect(read(rig)).toStrictEqual(
      expect.objectContaining({ allBars: "1", seconds: 1 }),
    );
  });

  it("keeps its bars when tracks shift, and doesn't say it moved", () => {
    const rig = heardTwoBars();

    rig.shift("live_set tracks 1");

    const answer = read(rig);

    expect(answer.allBars).toBe("1-2");
    expect(answer).not.toHaveProperty("moved");
  });
});
