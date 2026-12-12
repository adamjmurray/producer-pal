// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic), Claude Code (Anthropic)
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { SAME_TIME_EPSILON } from "#src/shared/config.ts";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import { children } from "#src/test/mocks/mock-live-api-property-helpers.ts";
import { registerMockObject } from "#src/test/mocks/mock-registry.ts";
import {
  newLandingLog,
  recordLandedClip,
  recordResize,
} from "../landing-log.ts";
import {
  type ClearedClipEntry,
  type ClearedClipsRead,
  reportClearedClips,
} from "../report-cleared-clips.ts";

const MAIN_LANE = { trackIndex: 0, takeLane: null };

/**
 * Report on some entries, reading each one's landed span off the log unless
 * told otherwise.
 * @param log - The call's landing log
 * @param written - The entries, and whether each already says it was cut short
 * @param spanOf - Where an entry's clip sat; defaults to the log's landing
 */
function reportEntries(
  log: ReturnType<typeof newLandingLog>,
  written: Array<{ entry: ClearedClipEntry; said: boolean }>,
  spanOf: ClearedClipsRead<ClearedClipEntry>["spanOf"] = (entry) =>
    log.landed.get(entry.id as string),
): void {
  reportClearedClips({ written, spanOf, log });
}

/**
 * Two clips the call landed one after the other, 12 and 8 beats long, the
 * second starting inside the first, then the read-back over both. `end` is
 * where Live left the first one's end once the second landed.
 * @param end - The first clip's end now, in beats
 * @param said - Whether the first entry already says it was cut short
 * @returns The two entries, once reported on
 */
function reportTwo(
  end: number,
  said = false,
): { first: ClearedClipEntry; second: ClearedClipEntry } {
  registerMockObject("live-set", {
    path: livePath.liveSet,
    properties: { signature_numerator: 4, signature_denominator: 4 },
  });
  registerMockObject("first", {
    path: livePath.track(0).arrangementClip(0),
    type: "Clip",
    properties: { start_time: 16, end_time: end },
  });
  registerMockObject("second", {
    path: livePath.track(0).arrangementClip(1),
    type: "Clip",
    properties: { start_time: 24, end_time: 32 },
  });

  const log = newLandingLog();
  const first: ClearedClipEntry = { id: "first", path: "t0[5|1]" };
  const second: ClearedClipEntry = { id: "second", path: "t0[7|1]" };

  recordLandedClip(log, MAIN_LANE, 16, { id: "first", length: 12 });
  recordLandedClip(log, MAIN_LANE, 24, { id: "second", length: 8 });
  reportEntries(log, [
    { entry: first, said },
    { entry: second, said: false },
  ]);

  return { first, second };
}

/**
 * Lands an 8-beat clip on another track, then reports on it and `entry`.
 * @param log - The call's landing log
 * @param entry - The entry under test
 * @returns The other clip's entry, once reported on
 */
function reportBesideOther(
  log: ReturnType<typeof newLandingLog>,
  entry: ClearedClipEntry,
): ClearedClipEntry {
  registerMockObject("other", {
    path: livePath.track(1).arrangementClip(0),
    type: "Clip",
    properties: { start_time: 0, end_time: 8 },
  });

  const other: ClearedClipEntry = { id: "other", path: "t1[1|1]" };

  recordLandedClip(log, { trackIndex: 1, takeLane: null }, 0, {
    id: "other",
    length: 8,
  });
  reportEntries(log, [
    { entry, said: false },
    { entry: other, said: false },
  ]);

  return other;
}

describe("reportClearedClips - a clip a later write cut the tail off", () => {
  it("says it was shortened, and how long it is now", () => {
    const { first, second } = reportTwo(24);

    expect(first).toStrictEqual({
      id: "first",
      path: "t0[5|1]",
      arrangementLength: "2bar",
      detail: "shortened by t0[7|1] later in this call",
    });
    expect(second).toStrictEqual({ id: "second", path: "t0[7|1]" });
  });

  it("leaves a clip that still ends where it landed alone", () => {
    expect(reportTwo(28).first).toStrictEqual({
      id: "first",
      path: "t0[5|1]",
    });
  });

  it("doesn't say it again for an entry that already says so", () => {
    expect(reportTwo(24, true).first).toStrictEqual({
      id: "first",
      path: "t0[5|1]",
    });
  });
});

describe("reportClearedClips - a clip that ends sooner with no later write", () => {
  /**
   * A clip that landed 16 beats long but Live left 12 beats long, and a resize
   * written only past its landed end. Nothing was written over its span.
   * @param unnamed - Whether a later write that can't be named follows
   * @returns The first clip's entry, once reported on
   */
  function reportLengthened(unnamed = false): ClearedClipEntry {
    registerMockObject("live-set", {
      path: livePath.liveSet,
      properties: { signature_numerator: 4, signature_denominator: 4 },
    });
    registerMockObject("short", {
      path: livePath.track(0).arrangementClip(0),
      type: "Clip",
      properties: { start_time: 16, end_time: 28 },
    });
    registerMockObject("whole", {
      path: livePath.track(0).arrangementClip(1),
      type: "Clip",
      properties: { start_time: 16, end_time: 32 },
    });
    const log = newLandingLog();
    const entry: ClearedClipEntry = { id: "short", path: "t0[5|1]" };

    recordLandedClip(log, MAIN_LANE, 16, { id: "short", length: 16 });
    recordResize(log, LiveAPI.from("whole"), 48);

    if (unnamed) {
      recordLandedClip(log, MAIN_LANE, 20, { id: "x", length: null });
    }

    reportBesideOther(log, entry);

    return entry;
  }

  it("says nothing of a clip Live left shorter, with nothing written over it", () => {
    expect(reportLengthened()).toStrictEqual({ id: "short", path: "t0[5|1]" });
  });

  it("still says a clip was cut when a write that can't be named reached it", () => {
    expect(reportLengthened(true)).toStrictEqual({
      id: "short",
      path: "t0[5|1]",
      arrangementLength: "3bar",
      detail: "shortened later in this call",
    });
  });
});

describe("reportClearedClips - a clip gone from its path with nothing written over it", () => {
  it("names what is left of it, without blaming a write", () => {
    registerMockObject("live-set", {
      path: livePath.liveSet,
      properties: { signature_numerator: 4, signature_denominator: 4 },
    });
    // Live moved the first clip off its spot and left a piece where it was.
    registerMockObject("first", {
      path: livePath.track(0).arrangementClip(1),
      type: "Clip",
      properties: { start_time: 40, end_time: 48 },
    });
    registerMockObject("piece", {
      path: livePath.track(0).arrangementClip(0),
      type: "Clip",
      properties: { start_time: 16, end_time: 24 },
    });
    registerMockObject("track_0", {
      path: livePath.track(0),
      type: "Track",
      properties: { arrangement_clips: children("piece") },
    });
    const log = newLandingLog();
    const first: ClearedClipEntry = { id: "first", path: "t0[5|1]" };

    recordLandedClip(log, MAIN_LANE, 16, { id: "first", length: 12 });
    const other = reportBesideOther(log, first);

    expect(first).toStrictEqual({
      id: "piece",
      path: "t0[5|1]",
      arrangementLength: "2bar",
      detail: "shortened later in this call",
    });
    expect(other).toStrictEqual({ id: "other", path: "t1[1|1]" });
  });
});

/**
 * Register the song and the given clips on track 0's main lane.
 * @param clips - Each clip's mock name, arrangement index and edges
 */
function registerClips(
  clips: Array<{ name: string; index: number; start: number; end: number }>,
): void {
  registerMockObject("live-set", {
    path: livePath.liveSet,
    properties: { signature_numerator: 4, signature_denominator: 4 },
  });

  for (const { name, index, start, end } of clips) {
    registerMockObject(name, {
      path: livePath.track(0).arrangementClip(index),
      type: "Clip",
      properties: { start_time: start, end_time: end },
    });
  }
}

describe("reportClearedClips - entries it can't check", () => {
  it("leaves an entry that names no clip alone", () => {
    registerClips([{ name: "second", index: 1, start: 24, end: 32 }]);

    const log = newLandingLog();
    const unnamed: ClearedClipEntry = { path: "t0[5|1]" };
    const second: ClearedClipEntry = { id: "second", path: "t0[7|1]" };

    recordLandedClip(log, MAIN_LANE, 24, { id: "second", length: 8 });
    reportEntries(
      log,
      [
        { entry: unnamed, said: false },
        { entry: second, said: false },
      ],
      () => ({
        lane: { kind: "track", trackIndex: 0 },
        start: 16,
        end: 28,
        order: 0,
      }),
    );

    expect(unnamed).toStrictEqual({ path: "t0[5|1]" });
    expect(second).toStrictEqual({ id: "second", path: "t0[7|1]" });
  });
});

describe("reportClearedClips - a clip gone with nothing to blame or keep", () => {
  it("says it was overwritten, without naming a write", () => {
    registerClips([]);
    // "first" isn't at the path its entry gave, and nothing was written over it.
    registerMockObject("first", {
      path: livePath.track(2).arrangementClip(0),
      type: "Clip",
      properties: { start_time: 16, end_time: 28 },
    });

    const log = newLandingLog();
    const first: ClearedClipEntry = { id: "first", path: "t0[5|1]" };

    recordLandedClip(log, MAIN_LANE, 16, { id: "first", length: 12 });
    reportBesideOther(log, first);

    expect(first).toStrictEqual({
      path: "t0[5|1]",
      detail: "overwritten later in this call",
    });
  });

  it("doesn't hand a clip another entry still names to a gone one", () => {
    // "kept" sits inside the span "gone" landed at, and its own entry still
    // finds it where it put it.
    registerClips([{ name: "kept", index: 1, start: 20, end: 24 }]);
    registerMockObject("gone", {
      path: livePath.track(2).arrangementClip(0),
      type: "Clip",
      properties: { start_time: 16, end_time: 28 },
    });
    registerMockObject("track_0", {
      path: livePath.track(0),
      type: "Track",
      properties: { arrangement_clips: children("kept") },
    });

    const log = newLandingLog();
    const kept: ClearedClipEntry = { id: "kept", path: "t0[6|1]" };
    const gone: ClearedClipEntry = { id: "gone", path: "t0[5|1]" };

    recordLandedClip(log, MAIN_LANE, 20, { id: "kept", length: 4 });
    recordLandedClip(log, MAIN_LANE, 16, { id: "gone", length: 12 });
    reportEntries(log, [
      { entry: kept, said: false },
      { entry: gone, said: false },
    ]);

    expect(gone).toStrictEqual({
      path: "t0[5|1]",
      detail: "overwritten later in this call",
    });
  });
});

describe("reportClearedClips - what counts as cutting a clip short", () => {
  /**
   * A clip that landed 16 beats long and now ends at `end`, with a resize of a
   * clip written over its span, then the read-back over it and a neighbor.
   * @param end - Where the first clip ends now
   * @param resizeOwn - Whether the resize is the first clip's own
   * @returns The first clip's entry
   */
  function reportWithResize(end: number, resizeOwn: boolean): ClearedClipEntry {
    registerClips([
      { name: "first", index: 0, start: 16, end },
      { name: "resized", index: 1, start: 0, end: 20 },
    ]);

    const log = newLandingLog();
    const entry: ClearedClipEntry = { id: "first", path: "t0[5|1]" };

    recordLandedClip(log, MAIN_LANE, 16, { id: "first", length: 16 });
    recordResize(
      log,
      LiveAPI.from(resizeOwn ? "first" : "resized"),
      resizeOwn ? 8 : 28,
    );

    reportBesideOther(log, entry);

    return entry;
  }

  it("blames a resize of another clip that reached into it", () => {
    expect(reportWithResize(28, false)).toStrictEqual({
      id: "first",
      path: "t0[5|1]",
      arrangementLength: "3bar",
      detail: "shortened by t0[6|1] later in this call",
    });
  });

  it("doesn't blame the clip's own resize", () => {
    expect(reportWithResize(28, true)).toStrictEqual({
      id: "first",
      path: "t0[5|1]",
    });
  });

  it("leaves a clip whose end can't be read", () => {
    registerClips([{ name: "later", index: 1, start: 24, end: 32 }]);
    registerMockObject("first", {
      path: livePath.track(0).arrangementClip(0),
      type: "Clip",
      properties: { start_time: 16 },
    });

    const log = newLandingLog();
    const entry: ClearedClipEntry = { id: "first", path: "t0[5|1]" };

    recordLandedClip(log, MAIN_LANE, 16, { id: "first", length: 16 });
    recordLandedClip(log, MAIN_LANE, 24, { id: "later", length: 8 });
    reportBesideOther(log, entry);

    expect(entry).toStrictEqual({ id: "first", path: "t0[5|1]" });
  });

  it("leaves a clip that ends within a hair of where it landed", () => {
    const entry = reportWithResize(32 - SAME_TIME_EPSILON, false);

    expect(entry).toStrictEqual({ id: "first", path: "t0[5|1]" });
  });
});
