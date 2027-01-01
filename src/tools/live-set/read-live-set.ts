// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import {
  livePath,
  type TrackPath,
} from "#src/shared/live-api-path-builders.ts";
import { returnClipsExist } from "#src/tools/shared/clip/slot-contents/return-track-clips.ts";
import {
  formatScale,
  readScalePitches,
  readScaleState,
} from "#src/tools/shared/schema/scale/scale-reading.ts";
import { automatedFieldNames } from "#src/tools/shared/arrangement/tracks/automated-fields.ts";
import { readOneScene } from "#src/tools/scene/read-scene.ts";
import { readLocators } from "#src/tools/shared/locator/locators.ts";
import { readReturnTrackInfo } from "#src/tools/shared/sends/return-track-info.ts";
import {
  type IncludeFlags,
  parseIncludeArray,
  READ_SONG_DEFAULTS,
} from "#src/tools/shared/tool-framework/include-params.ts";
import {
  round2dp,
  roundDisplayValue,
} from "#src/tools/shared/helpers/rounding.ts";
import {
  readOneTrack,
  readTrackGeneric,
} from "#src/tools/track/read/read-track.ts";
import { songMeter } from "#src/tools/shared/validation/helpers/song-meter.ts";

/** Count-In lengths by `count_in_duration` index */
const COUNT_IN_LENGTHS = ["none", "1bar", "2bar", "4bar"];

interface ReadLiveSetArgs {
  include?: string[];
}

/**
 * Read comprehensive information about the Live Set
 * @param args - The parameters
 * @param context - Internal context object (supplies the active notation)
 * @returns Live Set information including tracks, scenes, tempo, time signature, and scale
 */
export function readLiveSet(
  args: ReadLiveSetArgs = {},
  context: Partial<ToolContext> = {},
): Record<string, unknown> {
  const includeFlags = parseIncludeArray(args.include, READ_SONG_DEFAULTS);
  const liveSet = LiveAPI.from(livePath.liveSet);
  const trackIds = liveSet.getChildIds("tracks");
  const returnTrackIds = liveSet.getChildIds("return_tracks");
  const sceneIds = liveSet.getChildIds("scenes");

  // Build include array to propagate to track/scene readers
  const trackInclude = buildTrackInclude(includeFlags);

  // Only track mixer sends name their return tracks. Read them once for all the
  // tracks, and not at all when no track reports a mixer.
  const returnTracks =
    includeFlags.includeTracks && includeFlags.includeMixer
      ? readReturnTrackInfo()
      : undefined;

  // One pass over the session grid, shared by the scenes and the tracks below:
  // each counts the same slots, so counting in both built every clip twice.
  const clipCounts =
    includeFlags.includeScenes || includeFlags.includeTracks
      ? sessionClipCounts(
          trackIds.length,
          sceneIds.length,
          returnClipsExist() ? returnTrackIds.length : 0,
        )
      : null;

  const liveSetName = liveSet.getName();
  // Read once: the result's time signature and the locators spell the same meter.
  const { numerator: timeSigNumerator, denominator: timeSigDenominator } =
    songMeter();
  const result: Record<string, unknown> = {
    ...(liveSetName ? { name: liveSetName } : {}),
    tempo: roundDisplayValue(liveSet.getProperty("tempo"), round2dp),
    timeSignature: `${String(timeSigNumerator)}/${String(timeSigDenominator)}`,
  };
  const automation = tempoAutomation();

  if (automation.length > 0) {
    result.automation = automation;
  }

  // Include full scene details or just the count
  if (includeFlags.includeScenes) {
    result.scenes = sceneIds.map((_sceneId, sceneIndex) =>
      readOneScene(
        {
          sceneIndex,
          include: trackInclude,
          clipCount: clipCounts?.perScene[sceneIndex],
        },
        context,
      ),
    );
  } else {
    result.sceneCount = sceneIds.length;
  }

  // Only include isPlaying when true
  const isPlaying = (liveSet.getProperty("is_playing") as number) > 0;

  if (isPlaying) {
    result.isPlaying = isPlaying;
  }

  if (includeFlags.includeRecording) {
    Object.assign(result, recordingFields(liveSet));
  }

  // Tracks: full details or counts
  if (includeFlags.includeTracks) {
    result.tracks = trackIds.map((_trackId, trackIndex) =>
      readOneTrack(
        {
          trackIndex,
          include: trackInclude,
          returnTracks,
          sessionClipCount: clipCounts?.perTrack[trackIndex],
        },
        context,
      ),
    );
    result.returnTracks = returnTrackIds.map(
      (_returnTrackId, returnTrackIndex) => {
        const returnTrack = LiveAPI.from(
          livePath.returnTrack(returnTrackIndex),
        );

        return readTrackGeneric({
          track: returnTrack,
          trackIndex: returnTrackIndex,
          category: "return",
          include: trackInclude,
          returnTracks,
          notation: context.notation,
          sessionClipCount: clipCounts?.perReturn[returnTrackIndex],
        });
      },
    );
    const masterTrack = LiveAPI.from(livePath.masterTrack());

    result.mainTrack = readTrackGeneric({
      track: masterTrack,
      trackIndex: null,
      category: "master",
      include: trackInclude,
      returnTracks,
      notation: context.notation,
    });
  } else {
    result.regularTrackCount = trackIds.length;
    result.returnTrackCount = returnTrackIds.length;
  }

  // Only include scale properties when scale is enabled
  const scale = readScaleState(liveSet);

  if (scale.enabled) {
    result.scale = formatScale(scale);
    result.scalePitches = readScalePitches(liveSet, scale.rootNote);
  }

  // Include locators when requested
  if (includeFlags.includeLocators) {
    result.locators = readLocators(
      liveSet,
      timeSigNumerator,
      timeSigDenominator,
    );
  }

  return result;
}

/**
 * Read the Arrangement Record switch and the Count-In length.
 * @param liveSet - LiveAPI instance for live_set
 * @returns `recordMode` and `countIn`, each left out when it can't be read
 */
function recordingFields(liveSet: LiveAPI): Record<string, unknown> {
  const mode = liveSet.getProperty("record_mode");
  const countIn =
    COUNT_IN_LENGTHS[liveSet.getProperty("count_in_duration") as number];

  return {
    ...(mode === 0 || mode === 1 ? { recordMode: mode === 1 } : {}),
    ...(countIn == null ? {} : { countIn }),
  };
}

/**
 * Name the Live Set fields with an arrangement lane. Only the tempo can have
 * one. The main track never plays from Session, so its state always reads true.
 * @returns `["tempo"]`, `["tempo (overridden)"]`, or empty without a lane
 */
function tempoAutomation(): string[] {
  const mixer = LiveAPI.from(livePath.masterTrack().mixerDevice());
  const songTempo = mixer.child("song_tempo");

  return songTempo.exists() ? automatedFieldNames([["tempo", songTempo]]) : [];
}

interface SessionClipCounts {
  /** Clips on each track, indexed by track */
  perTrack: number[];
  /** Clips on each Live 13 return track, indexed by return track; empty before Live 13 */
  perReturn: number[];
  /** Clips in each scene, indexed by scene, return tracks' included */
  perScene: number[];
}

/**
 * Count the session clips once, by track and by scene.
 *
 * Testing a slot means building an object for it, so the grid costs one build
 * per slot however it is counted — the saving is in counting it once. A Live
 * Set read never asks tracks or scenes for full clips, so both only ever want
 * these totals.
 * @param trackCount - Number of regular tracks
 * @param sceneCount - Number of scenes, which is every track's slot count
 * @param returnCount - Number of return tracks that have clip slots (Live 13),
 *   or 0
 * @returns Clip counts per track and per scene
 */
function sessionClipCounts(
  trackCount: number,
  sceneCount: number,
  returnCount: number,
): SessionClipCounts {
  const gridOf = (
    count: number,
    owner: (index: number) => TrackPath,
  ): boolean[][] =>
    Array.from({ length: count }, (_, index) =>
      Array.from({ length: sceneCount }, (__, sceneIndex) =>
        LiveAPI.from(owner(index).clipSlot(sceneIndex).clip()).exists(),
      ),
    );
  const grid = gridOf(trackCount, livePath.track);
  const returnGrid = gridOf(returnCount, livePath.returnTrack);

  return {
    perTrack: grid.map((row) => row.filter(Boolean).length),
    perReturn: returnGrid.map((row) => row.filter(Boolean).length),
    perScene: Array.from(
      { length: sceneCount },
      (_, sceneIndex) =>
        [...grid, ...returnGrid].filter((row) => row[sceneIndex]).length,
    ),
  };
}

/**
 * Build include array to propagate to track/scene readers
 * @param flags - Parsed include flags
 * @returns Array of include options recognized by readOneTrack/readOneScene
 */
function buildTrackInclude(flags: IncludeFlags): string[] {
  const include: string[] = [];

  if (flags.includeRoutings) {
    include.push("routings");
  }

  if (flags.includeMixer) {
    include.push("mixer");
  }

  if (flags.includeColor) {
    include.push("color");
  }

  return include;
}
