// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it, vi } from "vitest";
import {
  beginWarningCapture,
  capturedWarnings,
  mayHaveChanged,
} from "#src/shared/max/v8-warning-capture.ts";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import { children } from "#src/test/mocks/mock-live-api-property-helpers.ts";
import {
  registerMockObject,
  type RegisteredMockObject,
} from "#src/test/mocks/mock-registry.ts";
import { getMockWrites } from "#src/test/mocks/registry/mock-write-log.ts";
import { clearAutoStop } from "#src/tools/session/helpers/playback/auto-stop/auto-stop.ts";
import { playback } from "#src/tools/session/playback.ts";
import { setupTransport } from "../auto-stop/auto-stop-test-helpers.ts";
import { setupPlaybackLiveSet } from "../playback/playback-test-helpers.ts";

/** Where the song ends with no temp clip: 11|1 */
const SONG_LENGTH = 40;

const RECORD = { action: "play-arrangement", record: true };
/** 101|1, past the end of the song */
const PAST_END = { ...RECORD, startTime: "101|1" };
const ASKED_BEATS = 400;

interface SongOptions {
  /** The armed track; null arms none */
  armed?: "midi" | "audio" | "return" | null;
  /** Live takes no start position at all */
  startStuck?: boolean;
  /** More live_set properties */
  liveSetProps?: Record<string, unknown>;
  /** What Live throws when the temp clip is made, or deleted */
  createError?: string;
  deleteError?: string;
}

/**
 * A Set whose start position goes no further than `song_length`, which a clip
 * on t0 raises, as in Live. It starts at the top.
 * @param options - What is armed, and what Live refuses
 * @returns The live_set
 */
function setupSong({
  armed = "midi",
  startStuck = false,
  liveSetProps = {},
  createError,
  deleteError,
}: SongOptions = {}): RegisteredMockObject {
  let tempClipEnd = 0;
  let startTime = 0;

  const makeTempClip = (start: number): [string, string] => {
    if (createError != null) {
      throw new Error(createError);
    }

    tempClipEnd = start + 1;

    return ["id", "temp"];
  };

  const liveSet = setupPlaybackLiveSet({
    tracks: children("t0"),
    return_tracks: children("rt0"),
    scenes: children("scene"),
    ...liveSetProps,
  });

  Object.defineProperties(liveSet.properties, {
    song_length: { get: () => Math.max(SONG_LENGTH, tempClipEnd) },
    start_time: { get: () => startTime },
  });
  liveSet.set.mockImplementation((property: string, value: unknown) => {
    const beats = value as number;

    if (
      property === "start_time" &&
      !startStuck &&
      beats <= Math.max(SONG_LENGTH, tempClipEnd)
    ) {
      startTime = beats;
    }
  });

  registerMockObject("t0", {
    path: livePath.track(0),
    type: "Track",
    properties: {
      can_be_armed: 1,
      arm: armed === "midi" || armed === "audio" ? 1 : 0,
      has_midi_input: armed === "audio" ? 0 : 1,
    },
    methods: {
      create_midi_clip: (start) => makeTempClip(start as number),
      duplicate_clip_to_arrangement: (_id, start) =>
        makeTempClip(start as number),
      delete_clip: () => {
        if (deleteError != null) {
          throw new Error(deleteError);
        }

        tempClipEnd = 0;
      },
    },
  });
  registerMockObject("rt0", {
    path: livePath.returnTrack(0),
    type: "Track",
    properties: { can_be_armed: 1, arm: armed === "return" ? 1 : 0 },
  });
  registerMockObject("temp", {
    path: livePath.track(0).arrangementClip(0),
    type: "Clip",
  });
  // The scratch Session clip an audio track's temp clip is copied from.
  registerMockObject("scene", {
    path: livePath.scene(0),
    properties: { is_empty: 1 },
  });
  registerMockObject("slot", { path: livePath.track(0).clipSlot(0) });
  registerMockObject("scratch", {
    path: livePath.track(0).clipSlot(0).clip(),
    type: "Clip",
  });

  return liveSet;
}

/**
 * What the call wrote to Live, in order.
 * @returns Each write's name and args
 */
function writes(): Array<[string, ...unknown[]]> {
  return getMockWrites()
    .filter(({ name }) => name !== "get_version_string")
    .map(({ name, args }) => [name, ...args]);
}

const START_WRITE = ["start_time", ASKED_BEATS];
const TAKE_WRITES = [
  ["back_to_arranger", 0],
  ["record_mode", 1],
  ["start_playing"],
];
const TEMP_MIDI_CLIP = ["create_midi_clip", ASKED_BEATS, 1];
const DELETE_TEMP_CLIP = ["delete_clip", "id temp"];

describe("playback - where a recording starts", () => {
  it("writes the start once when Live takes it, with no temp clip", () => {
    setupSong();

    const result = playback({ ...RECORD, startTime: "11|1" });

    expect(writes()).toStrictEqual([["start_time", 40], ...TAKE_WRITES]);
    expect(result.record).toBe(true);
  });

  it.each([
    ["stopped", 0],
    ["playing", 1],
  ])(
    "starts past the end of a %s song, writing it while a temp clip is there",
    (_, isPlaying) => {
      setupSong({ liveSetProps: { is_playing: isPlaying } });

      const result = playback(PAST_END);

      expect(writes()).toStrictEqual([
        START_WRITE,
        TEMP_MIDI_CLIP,
        START_WRITE,
        DELETE_TEMP_CLIP,
        ...TAKE_WRITES,
      ]);
      expect(result).toStrictEqual({
        playing: true,
        record: true,
        armed: [{ id: "t0", path: "t0" }],
        loop: false,
      });
      expect(capturedWarnings()).toStrictEqual([]);
    },
  );

  it("uses a silent audio clip on an audio track", () => {
    const liveSet = setupSong({ armed: "audio" });

    playback(PAST_END, { silenceWavPath: "/silence.wav" });

    expect(writes()).toStrictEqual([
      START_WRITE,
      ["create_audio_clip", "/silence.wav"],
      ["warping", 1],
      ["looping", 1],
      ["loop_end", 1],
      ["duplicate_clip_to_arrangement", "id scratch", ASKED_BEATS],
      // The scratch Session clip
      ["delete_clip"],
      START_WRITE,
      DELETE_TEMP_CLIP,
      ...TAKE_WRITES,
    ]);
    expect(liveSet.properties.start_time).toBe(ASKED_BEATS);
  });

  it("records, and names the temp clip it couldn't delete", () => {
    setupSong({ deleteError: "Live refused delete_clip" });
    const capture = beginWarningCapture();

    expect(playback(PAST_END).record).toBe(true);
    expect(capturedWarnings()).toStrictEqual([
      "clip id temp on t0 at 101|1: couldn't remove the temp arrangement clip (Live refused delete_clip)",
    ]);
    expect(mayHaveChanged(capture)).toBe(true);
  });

  it("checks nothing with no startTime", () => {
    setupSong({ startStuck: true });

    expect(playback(RECORD).record).toBe(true);
    expect(writes()).toStrictEqual(TAKE_WRITES);
  });

  it("leaves a play that doesn't record to say where it started", () => {
    setupSong();

    const result = playback({ action: "play-arrangement", startTime: "101|1" });

    expect(writes()).toStrictEqual([
      START_WRITE,
      ["back_to_arranger", 0],
      ["start_playing"],
    ]);
    expect(result.startTime).toBe("1|1");
  });
});

// Each refusal is the whole message: "already changed" would be untrue.
describe("playback - a recording that can't start where asked", () => {
  it("says why when the temp clip can't be made", () => {
    setupSong({ createError: "Live refused create_midi_clip" });

    expect(() => playback(PAST_END)).toThrow(
      new Error(
        "nothing recorded: Live won't start at 101|1 (Live refused create_midi_clip)",
      ),
    );
    expect(writes()).toStrictEqual([START_WRITE, TEMP_MIDI_CLIP]);
  });

  it("refuses when the start doesn't land with a temp clip either", () => {
    setupSong({ startStuck: true });

    expect(() => playback(PAST_END)).toThrow(
      new Error("nothing recorded: Live won't start at 101|1"),
    );
    expect(writes()).toStrictEqual([
      START_WRITE,
      TEMP_MIDI_CLIP,
      START_WRITE,
      DELETE_TEMP_CLIP,
    ]);
  });

  it("deletes the temp clip when writing the start throws", () => {
    const liveSet = setupSong();
    let startWrites = 0;

    liveSet.set.mockImplementation(() => {
      startWrites++;

      if (startWrites === 2) {
        throw new Error("Live refused start_time");
      }
    });

    expect(() => playback(PAST_END)).toThrow(
      new Error(
        "nothing recorded: Live won't start at 101|1 (Live refused start_time)",
      ),
    );
    expect(writes().at(-1)).toStrictEqual(DELETE_TEMP_CLIP);
  });

  it("still names a temp clip it couldn't delete", () => {
    setupSong({ startStuck: true, deleteError: "Live refused delete_clip" });
    beginWarningCapture();

    expect(() => playback(PAST_END)).toThrow(
      new Error("nothing recorded: Live won't start at 101|1"),
    );
    expect(capturedWarnings()).toStrictEqual([
      expect.stringContaining("clip id temp on t0 at 101|1"),
    ]);
  });

  it("names a scratch Session clip it couldn't delete", () => {
    setupSong({ armed: "audio" });
    registerMockObject("slot", {
      path: livePath.track(0).clipSlot(0),
      methods: {
        delete_clip: () => {
          throw new Error("Live refused delete_clip");
        },
      },
    });
    beginWarningCapture();

    expect(playback(PAST_END).record).toBe(true);
    expect(capturedWarnings()).toStrictEqual([
      "t0: couldn't remove the scratch session clip (Live refused delete_clip)",
    ]);
  });

  // A temp clip there would cut the user's clips.
  it("makes no temp clip inside the song", () => {
    setupSong({ startStuck: true });

    expect(() => playback({ ...RECORD, startTime: "5|1" })).toThrow(
      new Error("nothing recorded: Live won't start at 5|1"),
    );
    expect(writes()).toStrictEqual([["start_time", 16]]);
  });

  it.each([
    ["no track", null],
    ["only a return track", "return" as const],
  ])("says no track is armed with %s armed", (_, armed) => {
    setupSong({ armed });

    expect(() => playback(PAST_END)).toThrow(
      new Error(
        "nothing recorded: no audio or MIDI track is armed, and Live won't start at 101|1",
      ),
    );
    expect(writes()).toStrictEqual([START_WRITE]);
  });

  it("leaves a running take alone", () => {
    setupSong({
      startStuck: true,
      liveSetProps: { is_playing: 1, record_mode: 1 },
    });

    expect(() => playback({ ...RECORD, startTime: "5|1" })).toThrow(
      "nothing recorded",
    );
    // No record_mode, stop_playing or start_playing
    expect(writes()).toStrictEqual([["start_time", 16]]);
  });
});

describe("playback - a refused recording and an earlier call's stop", () => {
  afterEach(async () => {
    clearAutoStop();
    await Promise.resolve();
    vi.unstubAllGlobals();
  });

  it.each([
    ["leaves one still armed", true],
    ["still knows how the last one ended", false],
  ])("%s", async (_, stillArmed) => {
    const world = setupTransport();

    const played = await playback(
      { action: "play-arrangement", startTime: "1|1", endTime: "2|1" },
      stillArmed ? { deadline: world.now() } : {},
    );

    expect(played.playing).toBe(stillArmed);
    // Live takes no start position from here on.
    world.liveSet.set.mockImplementation(() => {});

    expect(() => playback({ ...RECORD, startTime: "5|1" })).toThrow(
      "nothing recorded",
    );

    const waited = await playback({ action: "wait-for-stop" });

    expect(waited.autoStop).toBe("stopped at 2|1");
  });
});
