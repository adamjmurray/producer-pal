// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  livePath,
  type TrackPath,
} from "#src/shared/live-api-path-builders.ts";
import { children } from "#src/test/mocks/mock-live-api-property-helpers.ts";
import {
  registerMockObject,
  type RegisteredMockObject,
} from "#src/test/mocks/mock-registry.ts";
import { getMockWrites } from "#src/test/mocks/registry/mock-write-log.ts";
import { clearAutoStop } from "#src/tools/session/helpers/playback/auto-stop/auto-stop.ts";
import { playback } from "#src/tools/session/playback.ts";
import { setupTransport } from "../auto-stop/auto-stop-test-helpers.ts";
import {
  expectAllClipSlotsFired,
  keepStartTime,
  registerClipSlot,
  setupPlaybackLiveSet,
} from "../playback/playback-test-helpers.ts";

const PLAY = "play-arrangement";

/**
 * The live_set writes the call made, in order.
 * @returns Each write's name and args
 */
function liveSetWrites(): Array<[string, ...unknown[]]> {
  return getMockWrites()
    .filter(({ path }) => path === livePath.liveSet)
    .map(({ name, args }) => [name, ...args]);
}

/**
 * Register a track the live_set lists.
 * @param id - Its id
 * @param path - Its Live API path
 * @param props - can_be_armed and arm
 * @returns The track
 */
function track(
  id: string,
  path: TrackPath,
  props: { can_be_armed: number; arm?: number },
): RegisteredMockObject {
  return registerMockObject(id, {
    path,
    type: "Track",
    properties: props,
  });
}

/**
 * A Set with an armed track, an unarmed one, a group track (can't be armed)
 * and an armed return track. It starts at the top, and keeps the start
 * position written.
 * @param isPlaying - Whether the transport plays before the call
 * @param overrides - More live_set properties
 * @returns The live_set and the group track
 */
function setupRecordingSet(
  isPlaying = false,
  overrides: Record<string, unknown> = {},
): {
  liveSet: RegisteredMockObject;
  group: RegisteredMockObject;
} {
  const liveSet = setupPlaybackLiveSet({
    is_playing: isPlaying ? 1 : 0,
    start_time: 0,
    tracks: children("armed", "unarmed", "group"),
    return_tracks: children("ret"),
    ...overrides,
  });

  keepStartTime(liveSet);
  track("armed", livePath.track(0), { can_be_armed: 1, arm: 1 });
  track("unarmed", livePath.track(1), { can_be_armed: 1, arm: 0 });
  const group = track("group", livePath.track(2), { can_be_armed: 0 });

  track("ret", livePath.returnTrack(0), { can_be_armed: 1, arm: 1 });

  return { liveSet, group };
}

const RECORD_WRITES = [
  ["start_time", 16],
  ["back_to_arranger", 0],
  ["record_mode", 1],
  ["start_playing"],
];

describe("playback - play-arrangement with record", () => {
  // record_mode alone starts nothing with "Start Transport with Record" off.
  it.each([
    ["stopped", false],
    ["playing", true],
  ])(
    "from a %s transport, turns recording on, then starts in the same call",
    (_, isPlaying) => {
      setupRecordingSet(isPlaying);

      const result = playback({ action: PLAY, startTime: "5|1", record: true });

      expect(liveSetWrites()).toStrictEqual(RECORD_WRITES);
      expect(result).toStrictEqual({
        playing: true,
        record: true,
        armed: [
          { id: "armed", path: "t0" },
          { id: "ret", path: "rt0" },
        ],
        loop: false,
      });
    },
  );

  it("doesn't read arm on a track that can't be armed", () => {
    const { group } = setupRecordingSet();

    playback({ action: PLAY, record: true });

    expect(group.get).not.toHaveBeenCalledWith("arm");
  });

  it("still records with no track armed, and says none is", () => {
    setupPlaybackLiveSet({ tracks: children("unarmed"), return_tracks: [] });
    track("unarmed", livePath.track(0), { can_be_armed: 1, arm: 0 });

    const result = playback({ action: PLAY, record: true });

    expect(result.record).toBe(true);
    expect(result.armed).toStrictEqual([]);
    expect(liveSetWrites()).toContainEqual(["record_mode", 1]);
  });

  it("plays without recording on record: false", () => {
    setupRecordingSet();

    const result = playback({ action: PLAY, record: false });

    expect(liveSetWrites()).toStrictEqual([
      ["back_to_arranger", 0],
      ["start_playing"],
    ]);
    expect(result).not.toHaveProperty("record");
    expect(result).not.toHaveProperty("armed");
  });

  // Live leaves record_mode on until the transport stops, so a play during a
  // take would record another over what is at the new position.
  it.each([
    ["no record", {}, true],
    ["record: false", { record: false }, true],
    ["record armed on a stopped transport", {}, false],
  ])(
    "turns arrangement record off before playing with %s",
    (_, args, playing) => {
      setupRecordingSet(playing, { record_mode: 1 });

      const result = playback({ action: PLAY, startTime: "5|1", ...args });

      expect(liveSetWrites()).toStrictEqual([
        ["record_mode", 0],
        ["start_time", 16],
        ["back_to_arranger", 0],
        ["start_playing"],
      ]);
      expect(result).toStrictEqual({
        playing: true,
        record: false,
        loop: false,
      });
    },
  );

  it("starts a new take over a running one with record: true", () => {
    setupRecordingSet(true, { record_mode: 1 });

    const result = playback({ action: PLAY, startTime: "5|1", record: true });

    expect(liveSetWrites()).toStrictEqual(RECORD_WRITES);
    expect(result.record).toBe(true);
  });

  it.each(["update-arrangement", "stop"])(
    "leaves arrangement record to Live on %s",
    (action) => {
      setupRecordingSet(true, { record_mode: 1 });

      const result = playback({ action, startTime: "5|1" });

      expect(liveSetWrites().map(([name]) => name)).not.toContain(
        "record_mode",
      );
      expect(result).not.toHaveProperty("record");
    },
  );

  it("refuses record with count-in on, changing nothing", () => {
    setupRecordingSet(false, { count_in_duration: 1 });

    expect(() =>
      playback({ action: PLAY, startTime: "5|1", record: true }),
    ).toThrow("record can't start with Count-In on in Live");
    expect(liveSetWrites()).toStrictEqual([]);
  });

  it("plays with count-in on when not recording", () => {
    setupPlaybackLiveSet({ count_in_duration: 1 });

    playback({ action: PLAY });

    expect(liveSetWrites()).toContainEqual(["start_playing"]);
  });

  it.each([
    "stop",
    "update-arrangement",
    "play-scene",
    "play-session-clips-synced",
    "wait-for-stop",
  ])("refuses record on %s, changing nothing", (action) => {
    setupRecordingSet(true);

    expect(() => playback({ action, record: true })).toThrow(
      `record is only for action "play-arrangement" or "play-session-clips"; this call has action "${action}". Change the action or drop record.`,
    );
    expect(liveSetWrites()).toStrictEqual([]);
  });
});

// The restart that lines several clips up stops the transport, and with it
// Live's arrangement record.
describe("playback - several session clips and a running take", () => {
  it.each([
    ["recording into the arrangement", { is_playing: 1, record_mode: 1 }, []],
    [
      "playing but not recording",
      { is_playing: 1, record_mode: 0 },
      ["stop_playing", "start_time", "start_playing"],
    ],
    [
      "stopped with record armed",
      { is_playing: 0, record_mode: 1 },
      ["stop_playing", "start_time", "start_playing"],
    ],
    [
      "stopped",
      { is_playing: 0, record_mode: 0 },
      ["stop_playing", "start_time", "start_playing"],
    ],
  ])(
    "restarts the transport only with no take to end: %s",
    (_, state, writes) => {
      setupPlaybackLiveSet({ start_time: 16, ...state });
      const slots = [registerClipSlot(0, 0), registerClipSlot(2, 0)];

      registerMockObject("a", { path: livePath.track(0).clipSlot(0).clip() });
      registerMockObject("b", { path: livePath.track(2).clipSlot(0).clip() });

      const result = playback({
        action: "play-session-clips",
        path: "t0/s0,t2/s0",
      });

      expectAllClipSlotsFired(slots);
      expect(liveSetWrites().map(([name]) => name)).toStrictEqual(writes);
      expect(result).toStrictEqual({
        playing: true,
        clip: [
          { id: "a", path: "t0/s0" },
          { id: "b", path: "t2/s0" },
        ],
      });
    },
  );
});

// Live changed before the throw, so the error says what the caller now has.
describe("playback - record failing after Live changed", () => {
  let liveSet: RegisteredMockObject;

  beforeEach(() => {
    liveSet = setupRecordingSet(true).liveSet;
  });

  it("names the start position when turning recording on fails", () => {
    keepStartTime(liveSet, (property) => {
      if (property === "record_mode") {
        throw new Error("Live refused record_mode");
      }
    });

    expect(() =>
      playback({ action: PLAY, startTime: "5|1", record: true }),
    ).toThrow("Live refused record_mode; already changed: start time");
  });

  it("names the record switch when starting the transport then fails", () => {
    liveSet.call.mockImplementation((name: string) => {
      if (name === "start_playing") {
        throw new Error("Live refused start_playing");
      }
    });

    expect(() =>
      playback({ action: PLAY, startTime: "5|1", record: true }),
    ).toThrow(
      "Live refused start_playing; already changed: start time, arrangement record on",
    );
  });

  it("names the ended take when starting a plain play then fails", () => {
    liveSet = setupRecordingSet(true, { record_mode: 1 }).liveSet;
    liveSet.call.mockImplementation((name: string) => {
      if (name === "start_playing") {
        throw new Error("Live refused start_playing");
      }
    });

    expect(() => playback({ action: PLAY, startTime: "5|1" })).toThrow(
      "Live refused start_playing; already changed: arrangement record off, start time",
    );
  });
});

describe("playback - record with endTime", () => {
  /**
   * Record to 2|1 with a deadline too short to hold for it, so the stop is
   * still armed after.
   */
  async function startTakeWithArmedStop(): Promise<void> {
    const world = setupTransport();
    const result = await playback(
      { action: PLAY, startTime: "1|1", endTime: "2|1", record: true },
      { deadline: world.now() },
    );

    expect(result.autoStop).toContain("playing");
    world.liveSet.properties.record_mode = 1;
  }

  afterEach(async () => {
    clearAutoStop();
    await Promise.resolve();
    vi.unstubAllGlobals();
  });

  it("drops the recording's armed stop on a plain play", async () => {
    await startTakeWithArmedStop();

    expect(playback({ action: PLAY, startTime: "5|1" }).record).toBe(false);

    const waited = await playback({ action: "wait-for-stop" });

    expect(waited.autoStop).toBe("no stop armed");
    expect(waited.playing).toBe(true);
  });

  it("replaces the recording's armed stop on a play with endTime", async () => {
    await startTakeWithArmedStop();

    const result = await playback({
      action: PLAY,
      startTime: "5|1",
      endTime: "6|1",
    });

    expect(result.record).toBe(false);
    expect(result.autoStop).toBe("stopped at 6|1");
  });

  // The mock transport, like Live with "Start Transport with Record" off, only
  // starts on start_playing: a call that left it out would never stop.
  it("records from a stopped transport and stops at endTime", async () => {
    const world = setupTransport();

    const result = await playback({
      action: PLAY,
      startTime: "1|1",
      endTime: "2|1",
      record: true,
    });

    expect(result.autoStop).toBe("stopped at 2|1");
    expect(result.playing).toBe(false);
    expect(result.armed).toStrictEqual([]);
    expect(world.liveSet.set).toHaveBeenCalledWith("record_mode", 1);
    expect(world.liveSet.call).toHaveBeenCalledWith("start_playing");
    expect(world.liveSet.call).toHaveBeenCalledWith("stop_playing");
  });
});
