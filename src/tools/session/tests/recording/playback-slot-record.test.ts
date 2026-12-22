// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import { children } from "#src/test/mocks/mock-live-api-property-helpers.ts";
import { capturedWarnings } from "#src/shared/max/v8-warning-capture.ts";
import {
  mockNonExistentObjects,
  registerMockObject,
  type RegisteredMockObject,
} from "#src/test/mocks/mock-registry.ts";
import { getMockWrites } from "#src/test/mocks/registry/mock-write-log.ts";
import { emptySlotSkip } from "#src/tools/session/helpers/playback/session-clips/slot-recording.ts";
import { toolDefPlayback } from "#src/tools/session/playback.def.ts";
import { playback } from "#src/tools/session/playback.ts";
import {
  registerClipSlot,
  setupPlaybackLiveSet,
} from "../playback/playback-test-helpers.ts";

const PLAY = "play-session-clips";
const UNARMED = "empty slot not recorded: its track isn't armed";
const IGNORED = "slotRecordLength ignored: the slot has a clip, which plays";

type TrackState = "armed" | "unarmed" | "unarmable";

/**
 * Register a track and its slot in scene 0.
 * @param index - The track's index
 * @param state - Whether it is armed, or can't be
 * @param clipId - The clip in its slot, when it holds one
 * @returns The track and its slot
 */
function trackWithSlot(
  index: number,
  state: TrackState,
  clipId?: string,
): { track: RegisteredMockObject; slot: RegisteredMockObject } {
  const track = registerMockObject(`track${index}`, {
    path: livePath.track(index),
    type: "Track",
    properties:
      state === "unarmable"
        ? { can_be_armed: 0 }
        : { can_be_armed: 1, arm: state === "armed" ? 1 : 0 },
  });

  if (clipId != null) {
    registerMockObject(clipId, {
      path: livePath.track(index).clipSlot(0).clip(),
    });
  }

  return { track, slot: registerClipSlot(index, 0, clipId != null) };
}

/**
 * The Live calls the call made, in order, on every object.
 * @returns Each call's path, name and args
 */
function liveCalls(): Array<[string, string, ...unknown[]]> {
  return getMockWrites()
    .filter(({ kind }) => kind === "call")
    .map(({ path, name, args }) => [path, name, ...args]);
}

describe("playback - play-session-clips with record", () => {
  it("records each empty armed slot for its own length", () => {
    const liveSet = setupPlaybackLiveSet();
    const a = trackWithSlot(0, "armed").slot;
    const b = trackWithSlot(1, "armed").slot;

    const result = playback({
      action: PLAY,
      path: "t0/s0,t1/s0",
      record: true,
      slotRecordLength: "1bar,2bar",
    });

    expect(a.call).toHaveBeenCalledWith("fire", 4);
    expect(b.call).toHaveBeenCalledWith("fire", 8);
    // The resync after several fires doesn't cut the takes.
    expect(liveSet.call).toHaveBeenCalledWith("stop_playing");
    expect(liveSet.call).toHaveBeenCalledWith("start_playing");
    expect(result).toStrictEqual({
      playing: true,
      clip: [
        { path: "t0/s0", detail: "recording 1bar, then plays it" },
        { path: "t1/s0", detail: "recording 2bar, then plays it" },
      ],
    });
  });

  it("records until stopped with no length", () => {
    setupPlaybackLiveSet();
    const { slot } = trackWithSlot(0, "armed");

    const result = playback({ action: PLAY, path: "t0/s0", record: true });

    expect(slot.call).toHaveBeenCalledWith("fire");
    expect(result.clip).toStrictEqual({
      path: "t0/s0",
      detail: "recording until stopped",
    });
  });

  it("reads a lone length in the song meter, for every slot", () => {
    setupPlaybackLiveSet({ signature_numerator: 6, signature_denominator: 8 });
    const a = trackWithSlot(0, "armed").slot;
    const b = trackWithSlot(1, "armed").slot;

    playback({
      action: PLAY,
      path: "t0/s0,t1/s0",
      record: true,
      slotRecordLength: "1bar",
    });

    expect(a.call).toHaveBeenCalledWith("fire", 3);
    expect(b.call).toHaveBeenCalledWith("fire", 3);
  });

  it("plays a slot that has a clip, saying a length for it was ignored", () => {
    setupPlaybackLiveSet();
    const { slot } = trackWithSlot(0, "armed", "clip0");

    trackWithSlot(1, "armed");

    const result = playback({
      action: PLAY,
      id: "clip0",
      path: "t1/s0",
      record: true,
      slotRecordLength: "1bar,2bar",
    });

    expect(slot.call).toHaveBeenCalledWith("fire");
    expect(result.clip).toStrictEqual([
      { id: "clip0", path: "t0/s0", detail: IGNORED },
      { path: "t1/s0", detail: "recording 2bar, then plays it" },
    ]);
  });

  it("plays a slot that has a clip with nothing to say when no length was sent", () => {
    setupPlaybackLiveSet();
    trackWithSlot(0, "armed", "clip0");

    const result = playback({ action: PLAY, path: "t0/s0", record: true });

    expect(result.clip).toStrictEqual({ id: "clip0", path: "t0/s0" });
  });

  it("skips an empty slot on a track that isn't armed or can't be, without firing it", () => {
    setupPlaybackLiveSet();
    const unarmed = trackWithSlot(0, "unarmed").slot;
    const unarmable = trackWithSlot(1, "unarmable");
    const armed = trackWithSlot(2, "armed").slot;

    const result = playback({
      action: PLAY,
      path: "t0/s0,t1/s0,t2/s0",
      record: true,
      slotRecordLength: "1bar",
    });

    expect(unarmed.call).not.toHaveBeenCalled();
    expect(unarmable.slot.call).not.toHaveBeenCalled();
    // Reading arm on a track that can't be armed warns.
    expect(unarmable.track.get).not.toHaveBeenCalledWith("arm");
    expect(armed.call).toHaveBeenCalledWith("fire", 4);
    expect(result.clip).toStrictEqual([
      { path: "t0/s0", ok: false, detail: UNARMED },
      // Arming isn't the way out for a track that can't be armed.
      { path: "t1/s0", ok: false, detail: "no clip to play" },
      { path: "t2/s0", detail: "recording 1bar, then plays it" },
    ]);
  });

  it("throws for a lone empty slot on a track that isn't armed", () => {
    setupPlaybackLiveSet();
    trackWithSlot(0, "unarmed");

    expect(() =>
      playback({ action: PLAY, path: "t0/s0", record: true }),
    ).toThrow(UNARMED);
    expect(liveCalls()).toStrictEqual([]);
  });

  it("still skips an empty slot without record, armed or not", () => {
    setupPlaybackLiveSet();
    trackWithSlot(0, "armed");
    trackWithSlot(1, "armed", "clip1");

    const result = playback({ action: PLAY, path: "t0/s0,t1/s0" });

    expect(result.clip).toStrictEqual([
      { path: "t0/s0", ok: false, detail: "no clip to play" },
      { id: "clip1", path: "t1/s0" },
    ]);
  });

  it("says nothing of a lone length on a slot that has a clip", () => {
    setupPlaybackLiveSet();
    trackWithSlot(0, "armed", "clip0");
    trackWithSlot(1, "armed");

    const result = playback({
      action: PLAY,
      path: "t0/s0,t1/s0",
      record: true,
      slotRecordLength: "1bar",
    });

    expect(result.clip).toStrictEqual([
      { id: "clip0", path: "t0/s0" },
      { path: "t1/s0", detail: "recording 1bar, then plays it" },
    ]);
  });

  it("records a slot named twice once, with its last length", () => {
    setupPlaybackLiveSet();
    const { slot } = trackWithSlot(0, "armed");

    const result = playback({
      action: PLAY,
      path: "t0/s0,t0/s0",
      record: true,
      slotRecordLength: "1bar,2bar",
    });

    expect(slot.call).toHaveBeenCalledTimes(1);
    expect(slot.call).toHaveBeenCalledWith("fire", 8);
    expect(result.clip).toStrictEqual([
      { path: "t0/s0", detail: 'named again as "t0/s0" later in this call' },
      { path: "t0/s0", detail: "recording 2bar, then plays it" },
    ]);
  });

  it.each([
    ["stopped", 0, true],
    ["playing", 1, false],
  ])(
    "over a %s transport, restarts it after several fires: %s",
    (_, isPlaying, restarts) => {
      const liveSet = setupPlaybackLiveSet({ is_playing: isPlaying });

      trackWithSlot(0, "armed");
      trackWithSlot(1, "armed");

      playback({ action: PLAY, path: "t0/s0,t1/s0", record: true });

      // Over a playing transport the stop would end takes earlier calls began.
      expect(liveSet.call.mock.calls.some(([n]) => n === "stop_playing")).toBe(
        restarts,
      );
    },
  );

  it("still restarts a playing transport after several fires without record", () => {
    const liveSet = setupPlaybackLiveSet({ is_playing: 1 });

    trackWithSlot(0, "armed", "clip0");
    trackWithSlot(1, "armed", "clip1");

    playback({ action: PLAY, path: "t0/s0,t1/s0" });

    expect(liveSet.call).toHaveBeenCalledWith("stop_playing");
    expect(liveSet.call).toHaveBeenCalledWith("start_playing");
  });

  // Nothing is known of recording into one, so it stays as without record.
  it("leaves a return track's empty slot with no clip to play", () => {
    expect(emptySlotSkip({ returnIndex: 0, sceneIndex: 0 })).toBe(
      "no clip to play",
    );
  });

  it("changes the Set only when it records", () => {
    const { changesSet } = toolDefPlayback.toolOptions;

    expect(changesSet?.({ action: PLAY, record: true })).toBe(true);
    expect(changesSet?.({ action: PLAY })).toBe(false);
  });
});

describe("playback - a group track's slot with record", () => {
  /**
   * A group track (it can't be armed) and its slot in scene 0.
   * @param controlsClips - Whether a track inside it has a clip there
   * @returns The group's slot
   */
  function groupSlot(controlsClips: boolean): RegisteredMockObject {
    setupPlaybackLiveSet({ tracks: children("group") });
    // A group track's slot holds no clip of its own.
    mockNonExistentObjects();
    registerMockObject("group", {
      path: livePath.track(0),
      type: "Track",
      properties: { can_be_armed: 0, is_foldable: 1 },
    });

    const path = livePath.track(0).clipSlot(0);

    return registerMockObject(path, {
      path,
      properties: {
        has_clip: 0,
        controls_other_clips: controlsClips ? 1 : 0,
      },
    });
  }

  it("has no clip to play when nothing inside it has a clip there", () => {
    const slot = groupSlot(false);

    expect(() =>
      playback({ action: PLAY, path: "t0/s0", record: true }),
    ).toThrow("no clip to play");
    expect(slot.call).not.toHaveBeenCalled();
  });

  it.each([
    [
      "a per-slot list",
      "1bar,2bar",
      "slotRecordLength ignored: a group track's slot doesn't record",
    ],
    ["a lone value", "1bar", undefined],
  ])("fires as without record, given %s", (_, slotRecordLength, detail) => {
    const slot = groupSlot(true);

    trackWithSlot(1, "armed");

    const result = playback({
      action: PLAY,
      path: "t0/s0,t1/s0",
      record: true,
      slotRecordLength,
    });

    expect(slot.call).toHaveBeenCalledWith("fire");
    expect((result.clip as object[])[0]).toStrictEqual({
      path: "t0/s0",
      ...(detail != null && { detail }),
    });
  });
});

describe("playback - play-session-clips record refusals", () => {
  it.each([
    [
      "a length without record",
      { path: "t0/s0", slotRecordLength: "1bar" },
      "slotRecordLength is only for record: true. Add record: true or drop slotRecordLength.",
    ],
    [
      "a length with record: false",
      { path: "t0/s0", record: false, slotRecordLength: "1bar" },
      "slotRecordLength is only for record: true",
    ],
    [
      "a length on another action",
      {
        action: "play-session-clips-synced",
        path: "t0/s0",
        record: true,
        slotRecordLength: "1bar",
      },
      'slotRecordLength is only for action "play-session-clips"; this call has action "play-session-clips-synced"',
    ],
    [
      "a list of lengths that doesn't match the slots",
      {
        path: "t0/s0,t1/s0,t2/s0",
        record: true,
        slotRecordLength: "1bar,2bar",
      },
      "path names 3 slots but slotRecordLength names 2 lengths",
    ],
    [
      "a length that can't be read",
      { path: "t0/s0", record: true, slotRecordLength: "4" },
      'slotRecordLength: Invalid duration format: "4"',
    ],
    [
      "a length that spans nothing",
      { path: "t0/s0,t1/s0", record: true, slotRecordLength: "1bar,0bar" },
      'slotRecordLength "0bar" must be longer than zero',
    ],
  ])("refuses %s, changing nothing", (_, args, message) => {
    setupPlaybackLiveSet();
    trackWithSlot(0, "armed");
    trackWithSlot(1, "armed");
    trackWithSlot(2, "armed");

    expect(() => playback({ action: PLAY, ...args })).toThrow(message);
    expect(getMockWrites()).toStrictEqual([]);
  });

  it("refuses record with count-in on, changing nothing", () => {
    setupPlaybackLiveSet({ count_in_duration: 1 });
    trackWithSlot(0, "armed");

    expect(() =>
      playback({ action: PLAY, path: "t0/s0", record: true }),
    ).toThrow("record can't start with Count-In on in Live");
    expect(getMockWrites()).toStrictEqual([]);
  });
});

// Live changed before the throw, so the result says what the caller now has.
describe("playback - slot recording failing", () => {
  it("skips a slot whose fire Live refused, and records the rest", () => {
    setupPlaybackLiveSet();
    const failing = trackWithSlot(0, "armed").slot;

    trackWithSlot(1, "armed");
    failing.call.mockImplementation(() => {
      throw new Error("Live refused fire");
    });

    const result = playback({
      action: PLAY,
      path: "t0/s0,t1/s0",
      record: true,
    });

    expect(result.clip).toStrictEqual([
      { path: "t0/s0", ok: false, detail: "Live refused fire" },
      { path: "t1/s0", detail: "recording until stopped" },
    ]);
  });

  it("keeps the recording entries when the transport restart then fails", () => {
    const liveSet = setupPlaybackLiveSet();

    trackWithSlot(0, "armed");
    trackWithSlot(1, "armed");
    liveSet.call.mockImplementation((name: string) => {
      if (name === "start_playing") {
        throw new Error("Live refused start_playing");
      }
    });

    const result = playback({
      action: PLAY,
      path: "t0/s0,t1/s0",
      record: true,
    });

    expect(result).not.toHaveProperty("playing");
    expect(result.clip).toHaveLength(2);
    expect(capturedWarnings()).toStrictEqual([
      "Final step failed: Live refused start_playing; already changed: recording started, transport stopped; results may be incomplete or out of date; read them again before relying on them.",
    ]);
  });
});
