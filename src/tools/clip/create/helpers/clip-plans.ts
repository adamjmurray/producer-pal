// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// What each position the call names gets made from. sampleFile, timeSignature,
// start, length and firstStart pair 1:1 with the positions, so the meter, the
// region and even MIDI-vs-audio are settled per clip rather than per call.

import { type Notation } from "#src/shared/notation.ts";
import { errorMessage } from "#src/shared/error-message.ts";
import {
  refuseEmptyInEveryMeter,
  refuseEmptyLength,
} from "#src/tools/shared/schema/refuse-empty-length.ts";
import { failuresByMeter } from "#src/tools/clip/helpers/transform-meter-failures.ts";
import { tryParseTransform } from "#src/notation/transform/transform-evaluator.ts";
import { durationToAbletonBeats } from "#src/notation/barbeat/time/barbeat-time.ts";
import { type MidiNote } from "#src/tools/clip/helpers/clip-results.ts";
import {
  type ListEntries,
  splitList,
  valueForIndex,
} from "#src/tools/shared/validation/lists/list-pairing.ts";
import { prepareClipData } from "./clip-data-preparation.ts";
import {
  type ClipTimingContext,
  resolveClipTimingContext,
  type SongMeter,
} from "./clip-timing-context.ts";

/** Everything one position's clip is built from. */
export interface ClipPlan {
  /** Audio file for this clip, or null for a MIDI clip */
  sampleFile: string | null;
  /** The raw timeSignature for this clip, or null for the song's meter */
  timeSignature: string | null;
  /** The raw length for this clip, echoed back in its result */
  length: string | null;
  timing: ClipTimingContext;
  notes: MidiNote[];
  clipLength: number;
  /** Duplicate notes dropped when no transform runs, said on each clip's entry */
  droppedDuplicates: number;
  /** Notes that landed but likely aren't what was meant, said on its entry */
  notesHint: string | null;
  /**
   * Why this clip can't be made in its meter (a length that spans nothing in
   * it, a transform it can't read), which fails this clip only
   */
  failure?: string;
}

/** The per-clip params, as the caller sent them, plus the call-wide ones. */
export interface ClipPlanInputs {
  /** How many positions the call fills */
  count: number;
  song: SongMeter;
  sampleFile: string | null;
  timeSignature: string | null;
  start: string | null;
  length: string | null;
  firstStart: string | null;
  notationString: string | null;
  transformString: string | null;
  notation: Notation | undefined;
}

/** The per-clip values one position ended up with. */
interface ClipValues {
  sampleFile: string | null;
  timeSignature: string | null;
  start: string | null;
  length: string | null;
  firstStart: string | null;
}

/**
 * Work out what to build at each position the call names.
 *
 * Positions asking for the same timing share one plan, so the notation is
 * interpreted once per distinct meter and region.
 * @param inputs - The per-clip params as sent, and the call-wide ones
 * @returns One plan per position, in the order the call named them
 * @throws Error when a list has an empty entry, or a value won't parse
 */
export function buildClipPlans(inputs: ClipPlanInputs): ClipPlan[] {
  const { count } = inputs;
  const lists = {
    sampleFile: pairedList(inputs.sampleFile, count, "sampleFile"),
    timeSignature: pairedList(inputs.timeSignature, count, "timeSignature"),
    start: pairedList(inputs.start, count, "start"),
    length: pairedList(inputs.length, count, "length"),
    firstStart: pairedList(inputs.firstStart, count, "firstStart"),
  };
  const cache = new Map<string, ClipPlan>();

  const plans = Array.from({ length: count }, (_unused, index) => {
    const values: ClipValues = {
      sampleFile: valueAt(inputs.sampleFile, index, lists.sampleFile),
      timeSignature: valueAt(inputs.timeSignature, index, lists.timeSignature),
      start: valueAt(inputs.start, index, lists.start),
      length: valueAt(inputs.length, index, lists.length),
      firstStart: valueAt(inputs.firstStart, index, lists.firstStart),
    };
    const key = JSON.stringify(values);
    const cached = cache.get(key);

    if (cached != null) {
      return cached;
    }

    const plan = buildPlan(inputs, values);

    cache.set(key, plan);

    return plan;
  });

  markUnreadableTransforms(plans, inputs.transformString);

  return plans;
}

// --- Helpers below main exports ---

/**
 * Split one per-clip param against the positions. A list of the wrong length
 * was refused before this runs.
 * @param value - The raw param, as the caller sent it
 * @param count - How many positions the call fills
 * @param param - Which param it is
 * @returns One entry per position, or null when the value covers every one
 */
function pairedList(
  value: string | null,
  count: number,
  param: keyof ClipValues,
): ListEntries | null {
  return splitList(value ?? undefined, count, param);
}

/**
 * One position's value for a per-clip param.
 * @param value - The raw param, as the caller sent it
 * @param index - The position's place in the call
 * @param parsed - The split entries, or null when the value covers every one
 * @returns The value, or null when the call named none for this position
 */
function valueAt(
  value: string | null,
  index: number,
  parsed: ListEntries | null,
): string | null {
  return valueForIndex(value ?? undefined, index, parsed) ?? null;
}

/**
 * Read the transform once per meter before anything is created: the per-clip
 * transform runs after take lanes exist, and Live can't delete a lane. Even with
 * no notes to apply it to, a transform that can't be read is refused. A mistake
 * that is only this meter's marks its plans instead, so those clips fail and the
 * rest are made (see failuresByMeter).
 * @param plans - Every position's plan; audio plans read no transform
 * @param transformString - The transform, if sent
 */
function markUnreadableTransforms(
  plans: ClipPlan[],
  transformString: string | null,
): void {
  if (transformString == null) {
    return;
  }

  const groups = new Map<
    string,
    { plans: ClipPlan[]; strict: false; numerator: number; denominator: number }
  >();

  for (const plan of new Set(plans)) {
    const { timeSigNumerator: numerator, timeSigDenominator: denominator } =
      plan.timing;
    const key = `${numerator}/${denominator}`;

    if (!plan.sampleFile) {
      const group = groups.get(key) ?? {
        plans: [],
        strict: false,
        numerator,
        denominator,
      };

      group.plans.push(plan);
      groups.set(key, group);
    }
  }

  const failed = failuresByMeter(groups, (group) => {
    tryParseTransform(transformString, group.denominator, group.numerator);
  });

  for (const [key, error] of failed) {
    for (const plan of (groups.get(key) as { plans: ClipPlan[] }).plans) {
      plan.failure ??= errorMessage(error);
    }
  }
}

/**
 * Resolve one position's timing and notes.
 * @param inputs - The per-clip params as sent, and the call-wide ones
 * @param values - What this position asked for
 * @returns The plan for that position
 */
function buildPlan(inputs: ClipPlanInputs, values: ClipValues): ClipPlan {
  // An audio clip takes its length from the sample, so its `length` is ignored.
  const length = values.sampleFile ? null : values.length;

  if (length != null) {
    // Empty in every meter refuses the call; empty only in this clip's meter
    // (`1bar-n/1` in 4/4) fails just this clip, below.
    refuseEmptyInEveryMeter(length);
  }

  const timing = resolveClipTimingContext(
    inputs.song,
    values.timeSignature,
    values.sampleFile,
    {
      start: values.start,
      firstStart: values.firstStart,
      length: values.length,
    },
  );

  const failure = emptyLengthFailure(length, timing);
  const { notes, clipLength, droppedDuplicates, notesHint } = prepareClipData(
    values.sampleFile,
    inputs.notationString,
    timing.endBeats,
    timing.timeSigNumerator,
    timing.timeSigDenominator,
    inputs.notation,
    inputs.transformString,
  );

  return {
    sampleFile: values.sampleFile,
    timeSignature: values.timeSignature,
    length: values.length,
    timing,
    notes,
    clipLength,
    droppedDuplicates,
    notesHint,
    ...(failure == null ? {} : { failure }),
  };
}

/**
 * Says why a clip's length spans nothing in the clip's own meter.
 * @param length - The length as sent, or null when the clip has none to read
 * @param timing - The clip's meter and region
 * @returns The reason, or undefined when the length spans something
 */
function emptyLengthFailure(
  length: string | null,
  timing: ClipTimingContext,
): string | undefined {
  if (length == null) {
    return undefined;
  }

  try {
    refuseEmptyLength(
      length,
      durationToAbletonBeats(
        length,
        timing.timeSigNumerator,
        timing.timeSigDenominator,
      ),
    );
  } catch (error) {
    return errorMessage(error);
  }

  return undefined;
}
