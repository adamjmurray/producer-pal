// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { isDrumRackForTrack } from "#src/tools/clip/read/helpers/clip-resolution.ts";
import { STATE } from "#src/tools/constants.ts";
import { trackCategoryPath } from "#src/tools/shared/validation/helpers/path-from-index.ts";
import { computeState } from "#src/tools/shared/device/helpers/chain-info.ts";
import {
  AUTOMATION_UNKNOWN_FROM_SESSION,
  followsArrangement,
} from "#src/tools/shared/arrangement/tracks/follows-arrangement.ts";
import { automatedFieldNames } from "#src/tools/shared/arrangement/tracks/automated-fields.ts";
import { isFrozenTrack } from "#src/tools/shared/arrangement/tracks/frozen-track.ts";
import { joinDetails } from "#src/tools/shared/helpers/entry-details.ts";
import {
  readReturnTrackInfo,
  type ReturnTrackInfo,
} from "#src/tools/shared/sends/return-track-info.ts";
import {
  parseIncludeArray,
  READ_CLIP_DEFAULTS,
} from "#src/tools/shared/tool-framework/include-params.ts";
import {
  roundDisplayValue,
  roundGainDb,
  roundPan,
} from "#src/tools/shared/helpers/rounding.ts";
import {
  processAvailableRouting,
  processCurrentRouting,
} from "#src/tools/track/helpers/track-routing.ts";

interface SendInfo {
  gainDb: unknown;
  return: string;
  /** Omitted when no return track lines up with this send */
  returnId?: string;
}

interface MixerResult {
  gainDb?: unknown;
  panningMode?: string;
  pan?: unknown;
  leftPan?: unknown;
  rightPan?: unknown;
  sends?: SendInfo[];
  /** The mixer fields (and mute) with an arrangement lane, "(overridden)" where
   * the user overrode it. Omitted when none, or when the track plays from
   * Session. */
  automation?: string[];
  /** What the mixer read couldn't line up; goes on the track's own entry */
  detail?: string;
}

/**
 * Add optional boolean properties to track result
 * @param result - Result object to modify
 * @param track - Track object
 * @param canBeArmed - Whether the track can be armed
 * @param isGroup - Whether the track is a group
 */
export function addOptionalBooleanProperties(
  result: Record<string, unknown>,
  track: LiveAPI,
  canBeArmed: boolean,
  isGroup: boolean,
): void {
  const isArmed = canBeArmed ? (track.getProperty("arm") as number) > 0 : false;

  if (isArmed) {
    result.isArmed = isArmed;
  }

  if (isFrozenTrack(track)) {
    result.isFrozen = true;
  }

  if (isGroup) {
    result.isGroup = isGroup;
  }

  const isGroupMember = (track.getProperty("is_grouped") as number) > 0;

  if (isGroupMember) {
    result.isGroupMember = isGroupMember;
  }
}

/**
 * Add slot index properties for regular tracks
 * @param result - Result object to modify
 * @param track - Track object
 * @param category - Track category (regular, return, or master)
 */
export function addSlotIndices(
  result: Record<string, unknown>,
  track: LiveAPI,
  category: string,
): void {
  if (category !== "regular") {
    return;
  }

  const playingSlotIndex = track.getProperty("playing_slot_index") as number;

  if (playingSlotIndex >= 0) {
    result.playingSlotIndex = playingSlotIndex;
  }

  const firedSlotIndex = track.getProperty("fired_slot_index") as number;

  if (firedSlotIndex >= 0) {
    result.firedSlotIndex = firedSlotIndex;
  }
}

/**
 * Add state property if not default active state
 * @param result - Result object to modify
 * @param track - Track object
 * @param category - Track category (regular, return, or master)
 */
export function addStateIfNotDefault(
  result: Record<string, unknown>,
  track: LiveAPI,
  category: string,
): void {
  const trackState = computeState(track, category);

  if (trackState !== STATE.ACTIVE) {
    result.state = trackState;
  }
}

/**
 * Add routing information if requested
 * @param result - Result object to modify
 * @param track - Track object
 * @param category - Track category (regular, return, or master)
 * @param isGroup - Whether the track is a group
 * @param includeRoutings - Whether to include current routing info
 * @param includeAvailableRoutings - Whether to include available routing options
 */
export function addRoutingInfo(
  result: Record<string, unknown>,
  track: LiveAPI,
  category: string,
  isGroup: boolean,
  includeRoutings: boolean,
  includeAvailableRoutings: boolean,
): void {
  if (includeRoutings) {
    Object.assign(result, processCurrentRouting(track, category, isGroup));
  }

  if (includeAvailableRoutings) {
    Object.assign(result, processAvailableRouting(track, category, isGroup));
  }
}

/**
 * Add producer pal host information if applicable
 * @param result - Result object to modify
 * @param isProducerPalHost - Whether this is the Producer Pal host track
 */
export function addProducerPalHostInfo(
  result: Record<string, unknown>,
  isProducerPalHost: boolean,
): void {
  if (isProducerPalHost) {
    result.hasProducerPalDevice = true;
  }
}

/**
 * Read mixer device properties (gain, panning, and sends)
 * @param track - Track object
 * @param returnTracks - The Live Set's return tracks, when the caller already read them
 * @returns Object with gain, pan, sends and automation properties, or empty if mixer doesn't exist
 */
export function readMixerProperties(
  track: LiveAPI,
  returnTracks?: ReturnTrackInfo[],
): MixerResult {
  const mixer = track.child("mixer_device");

  if (!mixer.exists()) {
    return {};
  }

  const result: MixerResult = {};
  const automatable: Array<[string, LiveAPI]> = [];

  const volume = mixer.child("volume");

  if (volume.exists()) {
    result.gainDb = readGainDb(volume);
    automatable.push(["gainDb", volume]);
  }

  const panningMode = mixer.getProperty("panning_mode");
  const isSplitMode = panningMode === 1;

  // Only include panningMode when non-default (split)
  if (isSplitMode) {
    result.panningMode = "split";
  }

  if (isSplitMode) {
    const leftSplit = mixer.child("left_split_stereo");
    const rightSplit = mixer.child("right_split_stereo");

    if (leftSplit.exists()) {
      result.leftPan = readPan(leftSplit);
      automatable.push(["leftPan", leftSplit]);
    }

    if (rightSplit.exists()) {
      result.rightPan = readPan(rightSplit);
      automatable.push(["rightPan", rightSplit]);
    }
  } else {
    const panning = mixer.child("panning");

    if (panning.exists()) {
      result.pan = readPan(panning);
      automatable.push(["pan", panning]);
    }
  }

  const sends = mixer.getChildren("sends");

  if (sends.length > 0) {
    const returns = returnTracks ?? readReturnTrackInfo();

    if (sends.length !== returns.length) {
      result.detail = `send count (${sends.length}) doesn't match return track count (${returns.length})`;
    }

    result.sends = sends.map((send, i) => {
      const info = returns[i];
      const returnName = info?.name ?? `Return ${i + 1}`;

      automatable.push([`send ${returnName}`, send]);

      return {
        gainDb: readGainDb(send),
        return: returnName,
        // Names collide and get renamed, so the id is what a write quotes back.
        ...(info == null ? {} : { returnId: info.id }),
      };
    });
  }

  // Mute drives the track activator, which can carry an arrangement lane. The
  // main track has no mute.
  if (track.category !== "master") {
    const activator = mixer.child("track_activator");

    if (activator.exists()) {
      automatable.push(["mute", activator]);
    }
  }

  addAutomation(result, track, automatable);

  return result;
}

/**
 * Name the mixer fields that have an arrangement lane, or say why they can't
 * be known. The lane state only reads true while the track follows the
 * arrangement.
 * @param result - Mixer result to add `automation` or a `detail` to
 * @param track - The track
 * @param automatable - Each mixer field's name with its parameter
 */
function addAutomation(
  result: MixerResult,
  track: LiveAPI,
  automatable: Array<[string, LiveAPI]>,
): void {
  if (!followsArrangement(track)) {
    result.detail = joinDetails([
      result.detail,
      AUTOMATION_UNKNOWN_FROM_SESSION,
    ]);

    return;
  }

  const automation = automatedFieldNames(automatable);

  if (automation.length > 0) {
    result.automation = automation;
  }
}

/**
 * Handle track that doesn't exist by throwing an error
 * @param category - Track category (regular, return, or master)
 * @param trackIndex - Track index
 * @throws Error naming the path that holds no track
 */
export function handleNonExistentTrack(
  category: string,
  trackIndex: number | null,
): never {
  throw new Error(
    `no track at "${trackCategoryPath(category, trackIndex ?? 0)}"`,
  );
}

/**
 * Drum-rack detection for one track read, computed at most once and only if
 * something asks. `isDrumRackForTrack` walks the track's whole device tree, and
 * one track read can need the answer three times (session clips, arrangement
 * clips, take lanes). Still lazy: a group or return track reads no clips, and
 * must not pay for a walk nothing consumes.
 *
 * @param track - The track being read
 * @param include - The include array threaded to the nested clip reads
 * @returns A getter for whether nested clip reads should use drum mode
 */
export function drumModeForTrack(
  track: LiveAPI,
  include?: string[],
): () => boolean {
  let answer: boolean | null = null;

  return () =>
    (answer ??= clipReadsWantNotes(include) && isDrumRackForTrack(track));
}

/**
 * Read a pan parameter, rounded to Live's 1% steps
 * @param param - Panning DeviceParameter
 * @returns Pan from -1 to 1
 */
function readPan(param: LiveAPI): unknown {
  return roundDisplayValue(param.getProperty("value"), roundPan);
}

/**
 * Read a gain parameter, rounded to Live's 0.01 dB display steps
 * @param param - Volume or send DeviceParameter
 * @returns Gain in dB
 */
function readGainDb(param: LiveAPI): unknown {
  return roundDisplayValue(param.getProperty("display_value"), roundGainDb);
}

/**
 * Whether nested clip reads for this track will serialize notes — the only case
 * drum-rack detection feeds. Mirrors readOneClip's own include gating, so the
 * device walk is skipped when notes aren't requested.
 * @param include - The include array threaded to the nested clip reads
 * @returns True when the nested reads will format notes
 */
function clipReadsWantNotes(include?: string[]): boolean {
  return parseIncludeArray(include, READ_CLIP_DEFAULTS).includeClipNotes;
}
