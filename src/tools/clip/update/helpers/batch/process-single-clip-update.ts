// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { RENDERED_CHANGES } from "../entries/rendered-changes.ts";
import { type ClipContext } from "#src/notation/transform/helpers/transform-context.ts";
import { withClipWarningLabel } from "#src/notation/transform/transform-warning-label.ts";
import { type Notation } from "#src/shared/notation.ts";
import { readBackAudioClipProperties } from "#src/tools/clip/helpers/audio-clip-properties.ts";
import { type NoteUpdateResult } from "#src/tools/clip/helpers/clip-results.ts";
import { type CallScale } from "#src/tools/shared/schema/scale/call-scale.ts";
import { type ScaleRequest } from "#src/tools/shared/schema/scale/scale-parsing.ts";
import { targetLabel } from "#src/tools/shared/validation/object-path-for-api.ts";
import {
  applyAudioTransforms,
  forceWarpForLooping,
  setAudioParameters,
  handleWarpMarkerOperation,
} from "../audio-updates.ts";
import {
  handleDuplicateLoop,
  handleDuplicateLoopWithEdits,
  handleNoteUpdates,
} from "../notes/note-updates.ts";
import { handleQuantization } from "../notes/handle-quantization.ts";
import {
  type ClipReasons,
  ignoreClipParams,
  noteClipReadBack,
  noteClipReason,
  noteLanded,
} from "../entries/clip-reasons.ts";
import { type LandingLog } from "#src/tools/shared/clip/landings/landing-log.ts";
import { handlePositionOperations } from "../move/position-operations.ts";
import {
  type ClipPath,
  type ReturnSlotPath,
} from "#src/tools/shared/validation/helpers/object-paths.ts";
import { checkRegionUpFront } from "./check-region-up-front.ts";
import { writeClipMeter } from "./write-clip-meter.ts";
import { writeClipScaleParam } from "./write-clip-scale.ts";
import { buildClipContext, hasNoteEdits } from "../notes/note-transforms.ts";
import { reportNotesOutsideRegion } from "../notes/notes-outside-region.ts";
import { parseNoteEdits } from "../notes/note-edit-parsing.ts";
import { writeClipProperties } from "./write-clip-properties.ts";
import { checkTransformsForClipType } from "../notes/transform-clip-type.ts";
import { ignoreParamsWithoutNotes } from "../notes/params-without-notes.ts";
import {
  CLIP_IS_AUDIO,
  CLIP_IS_MIDI,
  ignoredText,
} from "#src/shared/max/ignored-wording.ts";

interface ClipResult {
  id: string;
  noteCount?: number;
  transformed?: number;
}

export interface ClipAudioWarpQuantizeParams {
  gainDb?: number;
  pitchShift?: number;
  warpMode?: string;
  warping?: boolean;
  warpOp?: string;
  warpBeatTime?: number;
  warpSampleTime?: number;
  warpDistance?: number;
  quantize?: number;
  quantizeGrid?: string;
  quantizePitch?: string;
}

export interface ProcessSingleClipUpdateParams extends ClipAudioWarpQuantizeParams {
  clip: LiveAPI;
  clipIndex: number;
  clipCount: number;
  notationString?: string;
  transformString?: string;
  preTransformString?: string;
  name?: string;
  color?: string;
  timeSignature?: string;
  start?: string;
  length?: string;
  firstStart?: string;
  looping?: boolean;
  duplicateLoop?: boolean;
  arrangementLengthBeats?: number | null;
  arrangementStartBeats?: number | null;
  /** Where this clip moves, from toPath (or the deprecated toSlot). */
  destination?: ClipPath | null;
  /** The return track slot an envelope clip moves to. */
  returnDestination?: ReturnSlotPath | null;
  /** A clip slot sent beside an arrangement start or length, to be noted as ignored. */
  ignoredDestination?: ClipPath | ReturnSlotPath | null;
  destinationParam: "toPath" | "toSlot";
  /** The param that named arrangementStartBeats. */
  startParam: "toPath" | "arrangementStart";
  /** Destination tracks the batch has already resolved, keyed by track index. */
  destinationTracks?: Map<number, LiveAPI>;
  context: Partial<ToolContext>;
  /** What the call asked Live about scales */
  callScale: CallScale;
  /** The scale this clip is asked to take, if the call sets one. */
  scaleRequest?: ScaleRequest;
  updatedClips: ClipResult[];
  landings: LandingLog;
  /** What each clip has to say beyond its result, for the clip's own entry. */
  reasons: ClipReasons;
}

/**
 * Process a single clip update: its audio params, properties, notes, and then
 * wherever the call sends it.
 * @param params - Every value one clip's update reads, and the collectors it
 *   writes to — see {@link ProcessSingleClipUpdateParams}
 */
export function processSingleClipUpdate(
  params: ProcessSingleClipUpdateParams,
): void {
  // Its properties can resize it (looping, length, region), which no write
  // below reports on its own, so the call's lane view reads it again.
  params.context.lanes?.clipChanged(params.clip);

  // The transform evaluators warn per clip but have no LiveAPI to name it with,
  // so the label comes from here. Everything inside is synchronous, which is
  // what makes a scope safe to use instead of a parameter.
  //
  // What a transform skips on this kind of clip goes to the clip's own entry.
  withClipWarningLabel(
    `clip ${targetLabel(params.clip)}`,
    () =>
      updateOneClip(
        checkTransformsForClipType(ignoreParamsWithoutNotes(params)),
      ),
    (reason) => noteTransformReason(params, reason),
  );
}

/**
 * Put what a transform skipped on the clip's entry, once however often it fires.
 * @param params - The clip's update params
 * @param reason - What the transform skipped and why
 */
function noteTransformReason(
  params: ProcessSingleClipUpdateParams,
  reason: string,
): void {
  if (!params.reasons.said.get(params.clip.id)?.includes(reason)) {
    noteClipReason(params.reasons, params.clip.id, reason);
  }
}

/**
 * Apply one clip's update, with transform warnings already labelled.
 * @param params - The full single-clip update params
 */
function updateOneClip(params: ProcessSingleClipUpdateParams): void {
  const {
    clip,
    clipIndex,
    clipCount,
    notationString,
    transformString,
    preTransformString,
    timeSignature,
    firstStart,
    looping,
    warpOp,
    warpBeatTime,
    warpSampleTime,
    warpDistance,
    quantize,
    quantizeGrid,
    quantizePitch,
    context,
    updatedClips,
    landings,
    reasons,
  } = params;
  const { callScale } = params;

  // Before the first write: a start or length the clip can't take skips it
  // with nothing changed.
  checkRegionUpFront(params);

  const { timeSigNumerator, timeSigDenominator } = writeClipMeter(
    clip,
    timeSignature,
    reasons,
  );

  const isAudioClip = (clip.getProperty("is_audio_clip") as number) > 0;

  // Before any note or transform, so they see the scale the clip ends up with.
  writeClipScaleParam(
    clip,
    params.scaleRequest,
    reasons,
    isAudioClip,
    callScale,
  );

  if (isAudioClip) {
    writeAudioParams(params);
  } else {
    parseNoteEdits(params, timeSigNumerator, timeSigDenominator);
    ignoreAudioParams(clip.id, reasons, params);
  }

  // Determine looping state. Read `wasLooping` here, after the audio params:
  // switching warp off forces looping off, and that counts as the before state.
  const wasLooping = (clip.getProperty("looping") as number) > 0;
  const isLooping = looping ?? wasLooping;

  if (firstStart != null && !isLooping) {
    ignoreClipParams(
      reasons,
      clip.id,
      ["firstStart"],
      ignoredText("firstStart", "the clip is not looping"),
    );
  }

  // Context for transform variables (clip.*, bar.*). Built only when the call
  // edits notes, because building it reads the scale and nothing else uses
  // it — a batch of renames would otherwise read the scale per clip.
  // prettier-ignore
  const buildContext = (): ClipContext | undefined =>
    hasNoteEdits(notationString, transformString, preTransformString)
      ? buildClipContext(clip, clipIndex, clipCount, timeSigNumerator, timeSigDenominator, callScale)
      : undefined;

  // Before the region write: an unwarped clip's region is sized at the rate its
  // pitch gives it, so a pitchShift transform that lands after leaves `length`
  // at the old rate. Its clip.* variables are the region as the call found it.
  const audioContext = isAudioClip
    ? handleAudioClipUpdate(clip, buildContext(), params)
    : undefined;

  // The meter is already written, so the rest of the properties leave it be.
  writeClipProperties(
    { ...params, timeSignature: undefined },
    {
      timeSigNumerator,
      timeSigDenominator,
      isLooping,
      wasLooping,
    },
  );

  // A MIDI clip's transforms see the region the call leaves it with.
  const clipContext = isAudioClip ? audioContext : buildContext();

  const noteResult = resolveNoteResult(params, {
    isAudioClip,
    clipContext,
    timeSigNumerator,
    timeSigDenominator,
    notation: context.notation,
  });

  reportNotesOutsideRegion(params, isAudioClip, noteResult);

  // Handle quantization (after notes so newly merged notes get quantized)
  handleQuantization(clip, reasons, {
    quantize,
    quantizeGrid,
    quantizePitch,
  });

  // Handle warp marker operations
  if (warpOp != null) {
    handleWarpMarkerOperation(
      clip,
      reasons,
      warpOp,
      warpBeatTime,
      warpSampleTime,
      warpDistance,
    );
  }

  // Handle position operations (a move from toPath, or arrangement start/length)
  handlePositionOperations({
    clip,
    isAudioClip,
    destination: params.destination,
    returnDestination: params.returnDestination,
    ignoredDestination: params.ignoredDestination,
    destinationParam: params.destinationParam,
    startParam: params.startParam,
    arrangementStartBeats: params.arrangementStartBeats,
    arrangementLengthBeats: params.arrangementLengthBeats,
    landings,
    destinationTracks: params.destinationTracks,
    context,
    updatedClips,
    noteResult,
    reasons,
  });
}

/**
 * Write the audio params, ahead of the region write: `warping` changes what the
 * region write means. It picks the unit the markers are in, forces `looping`
 * off, and switching it off resets end_marker to the whole file — which would
 * erase a start/length requested in the same call.
 * @param params - The full single-clip update params
 */
function writeAudioParams(params: ProcessSingleClipUpdateParams): void {
  const { clip, gainDb, pitchShift, warpMode, warping, looping, reasons } =
    params;

  setAudioParameters(clip, { gainDb, pitchShift, warpMode, warping, looping });
  const forcedWarp = forceWarpForLooping(clip, reasons, looping, warping);
  // `looping: true` vetoes `warping: false`, and turns warp on when it's off.
  const warpWritten = forcedWarp || (warping != null && looping !== true);

  if (
    warpWritten ||
    [gainDb, pitchShift, warpMode].some((value) => value != null)
  ) {
    noteLanded(reasons, RENDERED_CHANGES.audioParams, { id: clip.id });
  }

  noteClipReadBack(
    reasons,
    clip.id,
    readBackAudioClipProperties(clip, { gainDb, pitchShift, warpMode }),
  );
}

/**
 * Resolve the clip's note update: notes/transforms/preTransforms and the loop
 * double. duplicateLoop on a MIDI clip runs its own pipeline (preTransforms edit
 * the source, Live doubles the loop, then notes/transforms apply across the full
 * doubled clip). Audio clips take the normal path, where handleDuplicateLoop
 * refuses it on the clip's own entry (no MIDI to double) and audio transforms
 * were already applied in handleAudioClipUpdate.
 * @param params - The full single-clip update params
 * @param resolved - Derived per-clip values not present on params
 * @param resolved.isAudioClip - Whether the clip is an audio clip
 * @param resolved.clipContext - Clip-level context for transform variables, undefined when the call edits no notes
 * @param resolved.timeSigNumerator - Resolved time signature numerator
 * @param resolved.timeSigDenominator - Resolved time signature denominator
 * @param resolved.notation - Global notation setting the notes string is written in (or undefined)
 * @returns Note update result, or null if notes were not modified
 */
function resolveNoteResult(
  params: ProcessSingleClipUpdateParams,
  {
    isAudioClip,
    clipContext,
    timeSigNumerator,
    timeSigDenominator,
    notation,
  }: {
    isAudioClip: boolean;
    clipContext: ClipContext | undefined;
    timeSigNumerator: number;
    timeSigDenominator: number;
    notation: Notation | undefined;
  },
): NoteUpdateResult | null {
  const {
    clip,
    clipIndex,
    clipCount,
    notationString,
    transformString,
    preTransformString,
    duplicateLoop,
    reasons,
  } = params;

  if (duplicateLoop && !isAudioClip) {
    return handleDuplicateLoopWithEdits({
      clip,
      reasons,
      notationString,
      transformString,
      preTransformString,
      timeSigNumerator,
      timeSigDenominator,
      clipIndex,
      clipCount,
      notation,
      callScale: params.callScale,
    });
  }

  // Handle note updates (transforms already applied for audio clips above)
  const noteUpdateResult = handleNoteUpdates(
    clip,
    reasons,
    isAudioClip ? undefined : notationString,
    isAudioClip ? undefined : transformString,
    isAudioClip ? undefined : preTransformString,
    timeSigNumerator,
    timeSigDenominator,
    clipContext,
    notation,
  );

  return duplicateLoop ? handleDuplicateLoop(clip, reasons) : noteUpdateResult;
}

/**
 * Apply audio-clip-only updates: the transforms, and the reasons preTransforms
 * and notes leave on the entry. The audio parameters ran earlier, before the region
 * write — see the call site. Audio clips have no MIDI notes, so preTransforms
 * is unconditionally ignored.
 * @param clip - The audio clip to update
 * @param clipContext - Clip-level context for transform variables, undefined when the call sends no transforms
 * @param params - The full update params (audio fields are consumed)
 * @returns The context it was given, for the rest of the clip's update
 */
function handleAudioClipUpdate(
  clip: LiveAPI,
  clipContext: ClipContext | undefined,
  params: ProcessSingleClipUpdateParams,
): ClipContext | undefined {
  if (applyAudioTransforms(clip, params.transformString, clipContext)) {
    noteLanded(params.reasons, RENDERED_CHANGES.audioParams, { id: clip.id });
  }

  if (params.preTransformString != null) {
    ignoreClipParams(
      params.reasons,
      clip.id,
      ["preTransforms"],
      ignoredText("preTransforms", CLIP_IS_AUDIO),
    );
  }

  // Audio clips can't hold MIDI notes. Say so on the clip's entry rather than
  // letting the note write throw (mirrors create-clip's guard), so a
  // multi-clip batch keeps going. Transforms still ran above.
  if (params.notationString != null) {
    ignoreClipParams(
      params.reasons,
      clip.id,
      ["notes"],
      ignoredText("notes", CLIP_IS_AUDIO),
    );
  }

  return clipContext;
}

/** The audio-only params, as one update-clip call sent them. */
type ClipAudioParams = Pick<
  ClipAudioWarpQuantizeParams,
  "gainDb" | "pitchShift" | "warpMode" | "warping"
>;

/**
 * Say on a MIDI clip's entry that the audio-only params it was sent did
 * nothing. Only the ones the call actually sent are named, and `warping` counts
 * here because a MIDI clip has no sample to warp.
 * @param clipId - The MIDI clip, by the id the call found it at
 * @param reasons - What each clip has to say beyond its result, added to
 * @param audio - The audio-only params, as the call sent them
 * @param audio.gainDb - Requested gain in decibels
 * @param audio.pitchShift - Requested pitch shift in semitones
 * @param audio.warpMode - Requested warp mode
 * @param audio.warping - Requested warp state
 */
function ignoreAudioParams(
  clipId: string,
  reasons: ClipReasons,
  { gainDb, pitchShift, warpMode, warping }: ClipAudioParams,
): void {
  const sent = [
    gainDb != null ? "gainDb" : null,
    pitchShift != null ? "pitchShift" : null,
    warpMode != null ? "warpMode" : null,
    warping != null ? "warping" : null,
  ].filter((param) => param != null);

  if (sent.length === 0) {
    return;
  }

  ignoreClipParams(reasons, clipId, sent, ignoredText(sent, CLIP_IS_MIDI));
}
