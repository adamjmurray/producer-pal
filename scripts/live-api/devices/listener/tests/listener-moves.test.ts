// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import {
  type Rig,
  loadListener,
  oneSecond,
  read,
} from "./helpers/listener-rig-test-helpers.ts";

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

  it("doesn't read the old track's pieces again once it finds out", () => {
    const rig = heardTwoBars();

    rig.at(10);
    rig.move(OTHER, -1);
    // gen~ ends bar 3 before Live says so. The script finds out as it files the
    // bar, then looks again before gen~ has another piece.
    rig.hear(12);
    rig.say(11.9);
    rig.say(11.95);
    rig.at(16);
    rig.at(20);

    expect(read(rig).allBars).toBe("5");
  });

  it("leaves out the bar it moved in and what gen~ was hearing, and reads on after it", () => {
    const rig = heardTwoBars();

    rig.at(10);
    rig.move(OTHER, -1);
    // Only now does the script find out: the rig's one piece per bar makes that
    // cost it all of bar 4, where a real one is a beat.
    rig.at(12);
    rig.at(16);
    rig.at(20);

    expect(read(rig)).toStrictEqual(
      expect.objectContaining({ allBars: "5", measuredBars: "5", moved: true }),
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
    rig.at(20);

    expect(read(rig).allBars).toBe("1-2, 5");
  });

  it("leaves out the bar it moved in when the transport stops in it", () => {
    const rig = heardTwoBars();

    rig.at(10);
    rig.move(OTHER, -1);
    rig.playing(false);

    expect(read(rig).allBars).toBe("");
  });

  it("files a stopped bar under the track it was heard on when gen~ hears the stop after a move", () => {
    const rig = heardTwoBars();

    rig.at(11);
    rig.holdReads();
    rig.playing(false);
    rig.move(OTHER, -1);
    expect(read(rig).allBars).toBe("");
    rig.elapse();
    expect(read(rig).allBars).toBe("");

    rig.move(HOME, -1);

    expect(read(rig).allBars).toBe("1-3");
  });

  it("leaves out the bar it moved in when gen~ ends it before Live does", () => {
    const rig = heardTwoBars();

    rig.at(10);
    rig.move(OTHER, -1);
    rig.hear(12);
    rig.say(11.9);
    rig.playing(false);
    rig.move(HOME, -1);

    expect(read(rig).allBars).toBe("1-2");
  });

  it("files none of the old track's bars it had yet to read under the new one", () => {
    const rig = heardTwoBars();

    // Live is stuck for two bars, and the move is what it was busy with.
    rig.hear(12);
    rig.hear(16);
    rig.move(OTHER, -1);
    rig.at(17);
    rig.at(20);
    rig.at(24);

    expect(read(rig).allBars).toBe("6");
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
