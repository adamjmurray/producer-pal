// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import {
  livePath,
  type TrackPath,
} from "#src/shared/live-api-path-builders.ts";
import { children } from "#src/test/mocks/mock-live-api-property-helpers.ts";
import {
  mockNonExistentObjects,
  registerMockObject,
  type RegisteredMockObject,
} from "#src/test/mocks/mock-registry.ts";
import { playback } from "#src/tools/session/playback.ts";
import {
  keepStartTime,
  setupPlaybackLiveSet,
} from "../playback/playback-test-helpers.ts";

const RECORD = { action: "play-arrangement", record: true };

/** What is on one track of the test Set. */
interface TrackSpec {
  path: TrackPath;
  /** What `playing_slot_index` reads */
  slot: number;
  /** The clip in that slot; none for a group track's slot */
  clip?: { id: string; is_playing: number; is_recording?: number };
}

/**
 * A Set with the given tracks, none of them armed.
 * @param tracks - The regular tracks
 * @param options - The rest of the Set
 * @param options.returns - The return tracks
 * @param options.isPlaying - Whether the transport plays before the call
 * @param options.liveVersion - The version Live reports
 * @returns The live_set, and each track by its path
 */
function setUpSet(
  tracks: TrackSpec[],
  {
    returns = [],
    isPlaying = true,
    liveVersion = "12.4.17",
  }: {
    returns?: TrackSpec[];
    isPlaying?: boolean;
    liveVersion?: string;
  } = {},
): {
  liveSet: RegisteredMockObject;
  byPath: Map<string, RegisteredMockObject>;
} {
  mockNonExistentObjects();
  registerMockObject("live_app", {
    path: "live_app",
    methods: { get_version_string: () => liveVersion },
  });

  const byPath = new Map<string, RegisteredMockObject>();

  const register = ({ path, slot, clip }: TrackSpec): string => {
    const id = `track:${String(path)}`;

    byPath.set(
      String(path),
      registerMockObject(id, {
        path,
        type: "Track",
        properties: { can_be_armed: 0, playing_slot_index: slot },
      }),
    );

    if (clip != null) {
      const { id: clipId, ...properties } = clip;

      registerMockObject(clipId, {
        path: path.clipSlot(slot).clip(),
        type: "Clip",
        properties,
      });
    }

    return id;
  };

  const liveSet = setupPlaybackLiveSet({
    is_playing: isPlaying ? 1 : 0,
    tracks: children(...tracks.map(register)),
    return_tracks: children(...returns.map(register)),
  });

  keepStartTime(liveSet);

  return { liveSet, byPath };
}

const PLAYING: TrackSpec = {
  path: livePath.track(1),
  slot: 2,
  clip: { id: "beat", is_playing: 1 },
};
const NAMED = { id: "beat", path: "t1/s2" };

describe("playback - the session clips a recording stops", () => {
  it("names each one, with its slot", () => {
    setUpSet([
      { path: livePath.track(0), slot: -1 },
      PLAYING,
      // Stopped in Session
      { path: livePath.track(2), slot: -2 },
      {
        path: livePath.track(3),
        slot: 0,
        clip: { id: "take", is_playing: 1, is_recording: 1 },
      },
    ]);

    expect(playback(RECORD)).toStrictEqual({
      playing: true,
      startTime: "1|1",
      record: true,
      armed: [],
      stoppedSessionClips: [NAMED, { id: "take", path: "t3/s0" }],
      loop: false,
    });
  });

  it.each<[string, TrackSpec[], { isPlaying?: boolean }]>([
    ["no track plays one", [{ path: livePath.track(0), slot: -1 }], {}],
    [
      "the transport is stopped, with one to resume",
      [PLAYING],
      { isPlaying: false },
    ],
    [
      "the slot's clip ran out",
      [{ ...PLAYING, clip: { id: "beat", is_playing: 0 } }],
      {},
    ],
    [
      "only a group track names a slot, which has no clip",
      [{ path: livePath.track(0), slot: 0 }],
      {},
    ],
  ])("says nothing when %s", (_, tracks, options) => {
    setUpSet(tracks, options);

    const result = playback(RECORD);

    expect(result.record).toBe(true);
    expect(result).not.toHaveProperty("stoppedSessionClips");
  });

  it("names a return track's clip on Live 13", () => {
    setUpSet([], {
      returns: [
        {
          path: livePath.returnTrack(0),
          slot: 1,
          clip: { id: "envelope", is_playing: 1 },
        },
      ],
      liveVersion: "13.0",
    });

    expect(playback(RECORD).stoppedSessionClips).toStrictEqual([
      { id: "envelope", path: "rt0/s1" },
    ]);
  });

  it("doesn't ask a return track on Live 12, which has no slots", () => {
    const { byPath } = setUpSet([], {
      returns: [{ path: livePath.returnTrack(0), slot: 0 }],
    });

    expect(playback(RECORD)).not.toHaveProperty("stoppedSessionClips");
    expect(
      byPath.get(String(livePath.returnTrack(0)))!.get,
    ).not.toHaveBeenCalledWith("playing_slot_index");
  });

  it("reads them before it writes anything", () => {
    const { liveSet, byPath } = setUpSet([PLAYING]);
    let writesAtRead: number | undefined;
    const track = byPath.get(String(PLAYING.path))!;
    const get = track.get.getMockImplementation()!;

    track.get.mockImplementation((property: string) => {
      if (property === "playing_slot_index") {
        writesAtRead = liveSet.set.mock.calls.length;
      }

      return get(property);
    });

    playback({ ...RECORD, startTime: "5|1" });

    expect(writesAtRead).toBe(0);
    expect(liveSet.set).toHaveBeenCalledWith("back_to_arranger", 0);
  });

  it("records when a track can't be read, and says so on its entry", () => {
    const { liveSet, byPath } = setUpSet([
      { path: livePath.track(0), slot: 0 },
      PLAYING,
    ]);
    const track = byPath.get(String(livePath.track(0)))!;
    const get = track.get.getMockImplementation()!;

    track.get.mockImplementation((property: string) => {
      if (property === "playing_slot_index") {
        throw new Error("Live said no");
      }

      return get(property);
    });

    expect(playback(RECORD).stoppedSessionClips).toStrictEqual([
      {
        path: "t0",
        detail:
          "couldn't read whether a session clip was playing (Live said no)",
      },
      NAMED,
    ]);
    expect(liveSet.set).toHaveBeenCalledWith("record_mode", 1);
  });

  it("says nothing on a play that doesn't record", () => {
    setUpSet([PLAYING]);

    expect(playback({ action: "play-arrangement" })).not.toHaveProperty(
      "stoppedSessionClips",
    );
  });

  it.each([
    ["names the stop", [PLAYING], "; already changed: session clips stopped"],
    ["names none", [{ path: livePath.track(0), slot: -1 }], ""],
  ])(
    "%s it made when turning recording on then fails",
    (_, tracks, changed) => {
      const { liveSet } = setUpSet(tracks);

      liveSet.set.mockImplementation((property: string) => {
        if (property === "record_mode") {
          throw new Error("Live refused record_mode");
        }
      });

      expect(() => playback(RECORD)).toThrow(
        new Error(`Live refused record_mode${changed}`),
      );
    },
  );
});
