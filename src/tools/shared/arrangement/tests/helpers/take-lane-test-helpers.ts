// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { expect } from "vitest";
import { livePath, type PathLike } from "#src/shared/live-api-path-builders.ts";
import { children } from "#src/test/mocks/mock-live-api.ts";
import {
  deleteMockObject,
  lookupMockObject,
  registerMockObject,
  type RegisteredMockObject,
} from "#src/test/mocks/mock-registry.ts";

let uid = 0;

/**
 * Assert a take lane was told to create a MIDI clip at the given position.
 * @param laneIndex - Take lane index
 * @param start - Expected clip start, in beats
 * @param length - Expected clip length, in beats
 * @param trackIndex - Track holding the lane
 */
export function expectTakeLaneMidiClip(
  laneIndex: number,
  start: number,
  length = 4,
  trackIndex = 0,
): void {
  expect(
    lookupMockObject(undefined, livePath.track(trackIndex).takeLane(laneIndex))
      ?.call,
  ).toHaveBeenCalledWith("create_midi_clip", start, length);
}

/**
 * Assert the track created exactly one take lane, and that lane was told to
 * make a clip at each of the given starts.
 * @param track - The track the lane was created on
 * @param starts - Expected clip starts, in beats
 * @param laneIndex - The take lane that got the clips
 */
export function expectOneLaneWithClipsAt(
  track: RegisteredMockObject,
  starts: number[],
  laneIndex = 0,
): void {
  expect(track.call).toHaveBeenCalledExactlyOnceWith("create_take_lane");

  for (const start of starts) {
    expectTakeLaneMidiClip(laneIndex, start);
  }
}

export interface TakeLaneTrackOptions {
  trackIndex?: number;
  /** Number of pre-existing (empty) take lanes */
  initialLanes?: number;
  /** Length in beats for lane clips Live isn't told a length for (audio) */
  clipLength?: number;
  /** Make each lane's create_*_clip return a non-existent ref (id 0) */
  clipCreationFails?: boolean;
  /** Trim a clip a new one only partly covers, as Live does (it is left alone
   * by default) */
  trimsPartialOverlaps?: boolean;
  /** Live creates a real clip, then its add_new_notes throws — a post-creation failure. */
  postCreateFails?: boolean;
  /** Live creates a real clip, then writing its scale_mode throws. */
  scaleWriteFails?: boolean;
  /** 0 makes it an audio track, which an audio source can be copied to */
  hasMidiInput?: number;
  /** 1 makes it a group track, which has no take lanes */
  isFoldable?: number;
  /**
   * Seed clips into pre-existing lanes for overlap testing. Index i lists the
   * clip time ranges (in beats) to register on initial lane i.
   */
  initialLaneClips?: Array<Array<{ start: number; end: number }>>;
  /** Clips (in beats) to seed on the track's main lane. */
  mainLaneClips?: Array<{ start: number; end: number }>;
}

/**
 * Makes the track's `create_take_lane` fail after it has made some lanes, as
 * Live can: the lanes made stay, and the call that wanted more throws.
 * @param track - A track from {@link registerTakeLaneTrack}
 * @param lanes - How many lanes it makes before it gives up
 */
export function stopMakingTakeLanesAfter(
  track: RegisteredMockObject,
  lanes = 1,
): void {
  const create = track.methods.create_take_lane as () => unknown;
  let made = 0;

  track.methods.create_take_lane = () => {
    if (made++ >= lanes) {
      throw new Error("Live is unhappy");
    }

    return create();
  };
}

/**
 * Register a regular track with stateful take-lane support. `create_take_lane`
 * appends a lane and grows the track's `take_lanes` list; each lane's
 * `create_midi_clip` / `create_audio_clip` registers and returns a fresh
 * arrangement clip and grows the lane's `arrangement_clips` list.
 *
 * The track answers `create_midi_clip` / `create_audio_clip` too, landing on its
 * MAIN lane the way Live does even on a track that has take lanes — that's the
 * call a promote makes.
 * @param options - Track index, initial lane count, and clip length
 * @returns The registered track mock object
 */
export function registerTakeLaneTrack(
  options: TakeLaneTrackOptions = {},
): RegisteredMockObject {
  const {
    trackIndex = 0,
    initialLanes = 0,
    clipLength = 4,
    clipCreationFails = false,
    trimsPartialOverlaps = false,
    postCreateFails = false,
    scaleWriteFails = false,
    hasMidiInput = 1,
    isFoldable = 0,
    initialLaneClips = [],
    mainLaneClips: seededMainLane = [],
  } = options;
  const laneIds: string[] = [];

  // Mutating the props objects is reflected by the registry's get() (read live),
  // so create_take_lane / create_*_clip grow the child lists statefully.
  const registerLane = (laneIndex: number): string => {
    const laneId = `tl_lane_${uid++}`;
    const laneClips: string[] = [];
    const laneProps: Record<string, unknown> = {
      name: "Lane",
      arrangement_clips: children(),
    };

    seedClips(
      laneProps,
      laneClips,
      (index) =>
        livePath.track(trackIndex).takeLane(laneIndex).arrangementClip(index),
      initialLaneClips[laneIndex],
    );

    const owner: ClipOwner = {
      clips: laneClips,
      props: laneProps,
      pathFor: (index) =>
        livePath.track(trackIndex).takeLane(laneIndex).arrangementClip(index),
      clipLength,
      clipCreationFails,
      trimsPartialOverlaps,
      postCreateFails,
      scaleWriteFails,
    };
    const createClip = (
      kind: string,
      startBeats: unknown,
      lengthBeats?: unknown,
    ): unknown[] => createOwnedClip(owner, kind, startBeats, lengthBeats);

    const laneMock = registerMockObject(laneId, {
      path: String(livePath.track(trackIndex).takeLane(laneIndex)),
      type: "TakeLane",
      properties: laneProps,
      methods: {
        create_midi_clip: (_start, _length) =>
          createClip("is_midi_clip", _start, _length),
        create_audio_clip: (_file, _start) =>
          createClip("is_audio_clip", _start),
      },
    });

    // Live keeps a lane's name, so a read after a rename sees the new one.
    laneMock.set.mockImplementation((property: string, value: unknown) => {
      if (property === "name") {
        laneProps.name = value;
      }
    });

    return laneId;
  };

  for (let i = 0; i < initialLanes; i++) {
    laneIds.push(registerLane(i));
  }

  const mainLaneClips: string[] = [];
  const trackProps: Record<string, unknown> = {
    has_midi_input: hasMidiInput,
    is_foldable: isFoldable,
    take_lanes: children(...laneIds),
    arrangement_clips: children(),
  };

  seedClips(
    trackProps,
    mainLaneClips,
    (index) => livePath.track(trackIndex).arrangementClip(index),
    seededMainLane,
  );
  const mainLane: ClipOwner = {
    clips: mainLaneClips,
    props: trackProps,
    pathFor: (index) => livePath.track(trackIndex).arrangementClip(index),
    clipLength,
    clipCreationFails,
    trimsPartialOverlaps,
    postCreateFails,
    scaleWriteFails,
  };

  return registerMockObject(`tl_track_${trackIndex}`, {
    path: livePath.track(trackIndex),
    type: "Track",
    properties: trackProps,
    methods: {
      create_take_lane: () => {
        const laneId = registerLane(laneIds.length);

        laneIds.push(laneId);
        trackProps.take_lanes = children(...laneIds);

        return ["id", laneId];
      },
      create_midi_clip: (start, length) =>
        createOwnedClip(mainLane, "is_midi_clip", start, length),
      create_audio_clip: (_file, start) =>
        createOwnedClip(mainLane, "is_audio_clip", start),
    },
  });
}

/** Something clips can be created on: a take lane, or a track's main lane. */
interface ClipOwner {
  /** The owner's clip-id list, mutated in place */
  clips: string[];
  /** The owner's mutable props, whose `arrangement_clips` grows */
  props: Record<string, unknown>;
  /** Builds the clip path for a given index in that list */
  pathFor: (index: number) => PathLike;
  clipLength: number;
  clipCreationFails: boolean;
  trimsPartialOverlaps: boolean;
  postCreateFails: boolean;
  scaleWriteFails: boolean;
}

/**
 * The stateful half of Live's `create_midi_clip` / `create_audio_clip`:
 * registers a fresh arrangement clip on the owner and grows its clip list.
 * @param owner - Where the clip lands
 * @param kind - The `is_*_clip` property to set on it
 * @param startBeats - Start position Live was given
 * @param lengthBeats - Length Live was given (audio takes it from the sample)
 * @returns The Live-style `["id", <id>]` ref
 */
function createOwnedClip(
  owner: ClipOwner,
  kind: string,
  startBeats: unknown,
  lengthBeats?: unknown,
): unknown[] {
  // Simulate Live failing to create the clip (returns the "no object" ref).
  if (owner.clipCreationFails) {
    return ["id", "0"];
  }

  const clipId = `tl_clip_${uid++}`;
  const start = typeof startBeats === "number" ? startBeats : 0;
  // Honor the length Live was asked for, so a wrong one can't read back right.
  // create_audio_clip takes its length from the sample instead.
  const length =
    typeof lengthBeats === "number" ? lengthBeats : owner.clipLength;

  clearCoveredClips(owner, start, start + length);
  const clip = registerMockObject(clipId, {
    path: owner.pathFor(owner.clips.length),
    type: "Clip",
    properties: {
      is_arrangement_clip: 1,
      [kind]: 1,
      length,
      start_time: start,
      end_time: start + length,
    },
    ...(owner.postCreateFails && {
      methods: {
        add_new_notes: () => {
          throw new Error("notes failed");
        },
      },
    }),
  });

  if (owner.scaleWriteFails) {
    clip.set.mockImplementation((property: string) => {
      if (property === "scale_mode") {
        throw new Error("scale failed");
      }
    });
  }

  owner.clips.push(clipId);
  owner.props.arrangement_clips = children(...owner.clips);

  return ["id", clipId];
}

/**
 * Seed pre-existing clips into a lane's arrangement_clips for overlap testing.
 * No-op when there is nothing to seed (e.g. lanes created at runtime).
 * @param props - The lane's (or track's) mutable props object
 * @param clips - Its clip-id list (mutated in place)
 * @param pathFor - The clip path for a given index in that list
 * @param seeds - Clip ranges to seed
 */
function seedClips(
  props: Record<string, unknown>,
  clips: string[],
  pathFor: (index: number) => PathLike,
  seeds: Array<{ start: number; end: number }> | undefined,
): void {
  if (seeds == null || seeds.length === 0) {
    return;
  }

  for (const { start, end } of seeds) {
    const clipId = `tl_seed_clip_${uid++}`;

    registerMockObject(clipId, {
      path: pathFor(clips.length),
      type: "Clip",
      properties: seededClipProperties(start, end),
    });
    clips.push(clipId);
  }

  props.arrangement_clips = children(...clips);
}

/**
 * Everything a seeded lane clip has to answer, so a move can re-create it
 * elsewhere: a re-create reads the source's notes, region and meter, not just
 * where it sits.
 * @param start - Its arrangement start, in beats
 * @param end - Its arrangement end, in beats
 * @returns The clip's properties
 */
function seededClipProperties(
  start: number,
  end: number,
): Record<string, unknown> {
  return {
    is_arrangement_clip: 1,
    is_midi_clip: 1,
    start_time: start,
    end_time: end,
    length: end - start,
    looping: 1,
    start_marker: 0,
    loop_start: 0,
    loop_end: end - start,
    end_marker: end - start,
    signature_numerator: 4,
    signature_denominator: 4,
    muted: 0,
    name: "Take",
    color: 16711680,
  };
}

/**
 * Clear what a new clip lands on top of, the way an arrangement create does in
 * Live. Only a clip the new one covers whole — Live trims a partial overlap
 * instead, which this doesn't model.
 * @param owner - The lane or main lane the clip is created on
 * @param start - The new clip's start, in beats
 * @param end - The new clip's end, in beats
 */
function clearCoveredClips(owner: ClipOwner, start: number, end: number): void {
  if (owner.trimsPartialOverlaps) {
    trimPartialOverlaps(owner, start, end);
  }

  const survivors = owner.clips.filter((clipId) => {
    const props = lookupMockObject(clipId)?.properties;
    const clipStart = props?.start_time;
    const clipEnd = props?.end_time;

    if (typeof clipStart !== "number" || typeof clipEnd !== "number") {
      return true;
    }

    return clipStart < start || clipEnd > end;
  });

  if (survivors.length === owner.clips.length) {
    return;
  }

  for (const clipId of owner.clips) {
    if (!survivors.includes(clipId)) {
      deleteMockObject(clipId);
    }
  }

  owner.clips.length = 0;
  owner.clips.push(...survivors);
  owner.props.arrangement_clips = children(...owner.clips);
}

/**
 * Trim the clips a new one covers only partly: the front of one it runs into,
 * the back of one that runs into it.
 * @param owner - The lane or main lane the clip is created on
 * @param start - The new clip's start, in beats
 * @param end - The new clip's end, in beats
 */
function trimPartialOverlaps(
  owner: ClipOwner,
  start: number,
  end: number,
): void {
  for (const clipId of owner.clips) {
    const props = lookupMockObject(clipId)?.properties;
    const clipStart = props?.start_time;
    const clipEnd = props?.end_time;

    if (
      props == null ||
      typeof clipStart !== "number" ||
      typeof clipEnd !== "number"
    ) {
      continue;
    }

    if (clipStart >= start && clipStart < end && clipEnd > end) {
      props.start_time = end;
    } else if (clipStart < start && clipEnd > start && clipEnd <= end) {
      props.end_time = start;
    }
  }
}
