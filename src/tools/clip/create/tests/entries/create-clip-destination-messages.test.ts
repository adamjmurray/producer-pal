// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { beforeEach, describe, expect, it } from "vitest";
import { capturedWarnings } from "#src/shared/max/v8-warning-capture.ts";
import { createClip } from "#src/tools/clip/create/create-clip.ts";
import { setupArrangementClipMocks } from "../create-clip-test-helpers.ts";
import { twoSessionSlots } from "../notes/session-slot-test-helpers.ts";

const SAME_COUNT =
  "Comma-separated params must name the same number of entries, or one value that covers them all. To keep a comma inside a value, write it as \\,";

describe("createClip - what a destination with no position says", () => {
  beforeEach(() => {
    twoSessionSlots();
    setupArrangementClipMocks();
  });

  it.each([
    [
      "a bare track",
      { path: "t0" },
      'path "t0" names no position; add one, as "t0[5|1]", or use "t0/s<scene>" for a clip slot',
    ],
    [
      "a trackIndex",
      { trackIndex: 0 },
      'trackIndex 0 names no position; use path "t0[5|1]" for the arrangement, or "t0/s<scene>" for a clip slot',
    ],
    [
      "a take lane",
      { path: "t0/l1" },
      'path "t0/l1" names no position; add one, as "t0/l1[5|1]"; take lanes hold arrangement clips',
    ],
    [
      "a trackIndex with takeLane",
      { trackIndex: 0, takeLane: 2 },
      'trackIndex 0 with takeLane 2 names no position; use path "t0/l1[5|1]"; take lanes hold arrangement clips',
    ],
  ])("teaches how to name one for %s", async (_label, args, message) => {
    await expect(createClip(args)).rejects.toThrow(message);
  });
});

describe("createClip - legacy destination params that name too little", () => {
  beforeEach(() => {
    twoSessionSlots();
    setupArrangementClipMocks();
  });

  it("says a sceneIndex beside a slot list still has no track", async () => {
    await expect(createClip({ slot: "0/0", sceneIndex: 1 })).rejects.toThrow(
      'sceneIndex 1 has no track; use path "t<track>/s1"',
    );
  });
});

describe("createClip - lists that don't pair up", () => {
  beforeEach(() => {
    twoSessionSlots();
    setupArrangementClipMocks();
  });

  it("says to name a position per track, or one for them all", async () => {
    await expect(
      createClip({ path: "t0,t1,t2", arrangementStart: "1|1,2|1" }),
    ).rejects.toThrow(
      "path names 3 arrangement tracks but arrangementStart names 2 positions. Name one position per track, or one for them all.",
    );
  });

  it("says to drop a trailing comma that makes one side a list", async () => {
    await expect(
      createClip({ path: "t0,", arrangementStart: "1|1,2|1" }),
    ).rejects.toThrow(
      "path names 1 arrangement track but arrangementStart names 2 positions. Drop the trailing comma.",
    );
    await expect(
      createClip({ path: "t0,t1", arrangementStart: "1|1," }),
    ).rejects.toThrow(
      "path names 2 arrangement tracks but arrangementStart names 1 position. Drop the trailing comma.",
    );
  });

  it("names the destination param a name list is counted against", async () => {
    await expect(
      createClip({ slot: "0/0,0/1", name: "A,B,C" }),
    ).rejects.toThrow(
      `slot names 2 entries but name names 3 entries. ${SAME_COUNT}`,
    );
    await expect(
      createClip({
        slot: "0/0,0/1",
        trackIndex: 2,
        arrangementStart: "1|1,2|1",
        name: "A,B,C,D,E",
      }),
    ).rejects.toThrow(
      `slot with trackIndex and arrangementStart names 4 clips but name names 5 entries. ${SAME_COUNT}`,
    );
  });

  it("warns that an arrangementStart sent as the string null names nothing", async () => {
    await createClip({ path: "t0/s0", arrangementStart: "null" });

    expect(capturedWarnings()).toStrictEqual([
      'arrangementStart "null" names nothing',
    ]);
  });

  it("counts the positions when one track takes them all", async () => {
    await expect(
      createClip({
        path: "t2",
        arrangementStart: "1|1,2|1,3|1",
        name: "A,B",
      }),
    ).rejects.toThrow(
      `arrangementStart names 3 entries but name names 2 entries. ${SAME_COUNT}`,
    );
  });

  it("refuses an arrangementStart that names nothing", async () => {
    await expect(
      createClip({ path: "t0", arrangementStart: "," }),
    ).rejects.toThrow('invalid arrangementStart "," - it names nothing');
  });

  it("names the path in a locator that names no position", async () => {
    await expect(createClip({ path: "t0[loc:nope]" })).rejects.toThrow(
      'no locator found with name "nope" for path',
    );
  });
});

describe("createClip - params with nowhere to land", () => {
  beforeEach(() => {
    twoSessionSlots();
    setupArrangementClipMocks();
  });

  it("says a takeLane does nothing on session clips", async () => {
    await createClip({ slot: "0/0", takeLane: 2 });

    expect(capturedWarnings()).toStrictEqual([
      "takeLane ignored: session clips have no take lanes",
    ]);
  });

  it("leaves a takeLane alone on an arrangement clip", async () => {
    await createClip({ path: "t1[1|1]", takeLane: 2 });

    expect(capturedWarnings()).toStrictEqual([]);
  });

  it("says a takeLane does nothing on the session clips beside an arrangement one", async () => {
    await createClip({ path: "t0/s0,t1[1|1]", takeLane: 2 });

    expect(capturedWarnings()).toStrictEqual([
      "takeLane ignored: session clips have no take lanes",
    ]);
  });

  it("lets a slot list take a bare trackIndex for the arrangement beside it", async () => {
    const result = await createClip({
      slot: "0/0,0/1",
      trackIndex: 1,
      arrangementStart: "1|1",
    });

    expect(result).toHaveLength(3);
  });

  it("says a trackIndex does nothing without a position beside slots", async () => {
    await createClip({ slot: "0/0", trackIndex: 1 });

    expect(capturedWarnings()).toStrictEqual([
      'trackIndex ignored: an arrangement clip also needs a position (path "t1[5|1]")',
    ]);
  });
});

describe("createClip - a firstStart beside a clip with no length sent", () => {
  beforeEach(() => {
    twoSessionSlots();
  });

  it("takes one inside the notes' own length", async () => {
    expect(
      await createClip({
        path: "t0/s0",
        notes: "C3 1|1",
        looping: true,
        firstStart: "1|2",
      }),
    ).toStrictEqual({
      id: "clip-0-0",
      path: "t0/s0",
      noteCount: 1,
      length: "1bar",
    });
  });

  it("says one past it is ignored", async () => {
    expect(
      await createClip({
        path: "t0/s0",
        notes: "C3 1|1",
        looping: true,
        firstStart: "9|1",
      }),
    ).toStrictEqual({
      id: "clip-0-0",
      path: "t0/s0",
      noteCount: 1,
      length: "1bar",
      detail: "firstStart ignored: past the clip's content end",
    });
  });
});

describe("createClip - an empty entry in a per-clip list", () => {
  beforeEach(() => {
    twoSessionSlots();
  });

  it.each([
    ["sampleFile", ",/samples/b.wav"],
    ["timeSignature", ",3/4"],
    ["start", ",2|1"],
    ["firstStart", ",2|1"],
    ["length", ",2bar"],
  ])("names %s", async (param, value) => {
    await expect(
      createClip({ path: "t0/s0,t0/s1", [param]: value }),
    ).rejects.toThrow(`invalid ${param} "${value}" - it has an empty entry`);
  });
});
