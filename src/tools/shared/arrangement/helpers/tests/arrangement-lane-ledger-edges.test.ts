// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// The lane ledger's report across several writes, and how it uses the lane
// object a caller hands it.

import { beforeEach, describe, expect, it, vi } from "vitest";
import { SAME_TIME_EPSILON as EPS } from "#src/shared/config.ts";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import { LaneLedger } from "../arrangement-lane-ledger.ts";
import { MAIN, resetLaneMocks, setMainLane } from "./lane-view-fixtures.ts";

const TRACK_0 = { trackIndex: 0, takeLane: null };

describe("LaneLedger across several writes", () => {
  beforeEach(() => {
    resetLaneMocks();
  });

  it("measures a write against the lane as it stood before the first scan, however often it is scanned", () => {
    setMainLane([{ id: "a", start: 0, end: 8 }]);

    const ledger = new LaneLedger();

    ledger.scan(MAIN);
    setMainLane([{ id: "new", start: 0, end: 8 }]);
    // Another write to the lane scans it while this one is still in flight.
    ledger.scan(MAIN);

    expect(ledger.afterWrite(MAIN, ["new"])).toBe(
      "overwrote the clip at t0[1|1]",
    );
  });

  it("reports the clips it covered in timeline order, whatever order Live lists them in", () => {
    setMainLane([
      { id: "b", start: 16, end: 24 },
      { id: "a", start: 0, end: 8 },
    ]);

    const ledger = new LaneLedger();

    ledger.scan(MAIN);
    setMainLane([{ id: "new", start: 0, end: 24 }]);

    expect(ledger.afterWrite(MAIN, ["new"])).toBe(
      "overwrote the clip at t0[1|1]; overwrote the clip at t0[5|1]",
    );
  });

  it("takes a clip a write resized as it is now, not as it was", () => {
    setMainLane([{ id: "a", start: 0, end: 16 }]);

    const ledger = new LaneLedger();

    ledger.scan(MAIN);
    setMainLane([{ id: "a", start: 0, end: 8 }]);
    ledger.afterWrite(MAIN, ["a"]);
    setMainLane([
      { id: "a", start: 0, end: 8 },
      { id: "n", start: 8, end: 16 },
    ]);

    // The first write's own change to "a" is not the second write's doing.
    expect(ledger.afterWrite(MAIN, ["n"])).toBeUndefined();
  });
});

describe("LaneLedger.writeClip", () => {
  beforeEach(() => {
    resetLaneMocks();
  });

  it("leaves an entry as it was when the write displaced nothing", () => {
    setMainLane([{ id: "a", start: 0, end: 8 }]);

    const entry = new LaneLedger().writeClip(TRACK_0, null, () => {
      setMainLane([
        { id: "a", start: 0, end: 8 },
        { id: "new", start: 16, end: 24 },
      ]);

      return { id: "new" };
    });

    expect(entry).toStrictEqual({ id: "new" });
  });

  it("says a write inside a clip split it, naming the tail by where it is", () => {
    setMainLane([{ id: "a", start: 0, end: 32 }]);

    const entry = new LaneLedger().writeClip(TRACK_0, null, () => {
      setMainLane([
        { id: "a", start: 0, end: 8 },
        { id: "new", start: 8, end: 16 },
        { id: "tail", start: 16, end: 32 },
      ]);

      return { id: "new" };
    });

    expect(entry).toStrictEqual({
      id: "new",
      detail: "split the clip at t0[1|1] into t0[1|1] and t0[5|1]",
    });
  });

  it("reads the lane through the object it is given, and builds no other", () => {
    setMainLane([{ id: "a", start: 12, end: 20 }]);

    const lane = LiveAPI.from(livePath.track(0));
    const lookup = vi.spyOn(LiveAPI, "from");

    new LaneLedger().writeClip(TRACK_0, lane, () => {
      setMainLane([{ id: "new", start: 12, end: 24 }]);

      return { id: "new" };
    });

    expect(
      lookup.mock.calls.filter(
        ([id]) => String(id) === String(livePath.track(0)),
      ),
    ).toStrictEqual([]);
  });
});

describe("LaneLedger that skips the call's own clips, when Live cuts a clip", () => {
  beforeEach(() => {
    resetLaneMocks();
  });

  /**
   * One of the call's clips is cut by a later write, and a new clip turns up
   * in the lane. Whether that clip counts as the call's own shows when a still
   * later write covers it: the call's own clips aren't reported.
   * @param own - Where the call's first clip sits
   * @param tail - Where the new clip turns up
   * @returns Whether the clip the new one was covered by reports it
   */
  function reportsCoveringTail(
    own: [number, number],
    tail: [number, number],
  ): boolean {
    const before = { id: "before", start: 100, end: 108 };
    const first = { id: "first", start: own[0], end: own[1] };
    const second = { id: "second", start: 200, end: 208 };
    const ledger = new LaneLedger({ skipOwn: true });

    setMainLane([before]);
    ledger.scan(MAIN);
    setMainLane([before, first]);
    ledger.afterWrite(MAIN, ["first"]);
    setMainLane([
      before,
      first,
      second,
      { id: "tail", start: tail[0], end: tail[1] },
    ]);
    ledger.afterWrite(MAIN, ["second"]);
    setMainLane([
      before,
      first,
      second,
      { id: "third", start: tail[0], end: tail[1] },
    ]);

    return ledger.afterWrite(MAIN, ["third"]) != null;
  }

  it("takes a new clip inside one of the call's clips for the call's own, even beside a clip that isn't", () => {
    expect(reportsCoveringTail([0, 32], [8, 16])).toBe(false);
  });

  it.each([
    ["at its start", [0, 8]],
    ["a rounding after its start", [EPS, 8]],
    ["a rounding before its end", [32 - EPS, 40]],
    ["at its end", [32, 40]],
    ["past its end", [40, 48]],
  ] as const)("does not take a new clip %s for the call's own", (_, tail) => {
    expect(reportsCoveringTail([0, 32], [...tail])).toBe(true);
  });
});
