// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { parseNotation } from "#src/notation/notation.ts";
import { type TimeSignature } from "../clip-beat-positions.ts";
import { hasNoteEdits } from "./note-transforms.ts";
import { tryParseTransform } from "#src/notation/transform/transform-evaluator.ts";
import { errorMessage } from "#src/shared/error-message.ts";
import { noNotesReason } from "#src/tools/shared/clip/slot-contents/clip-kind.ts";
import { failuresByMeter } from "#src/tools/clip/helpers/transform-meter-failures.ts";

/** The note edits one update-clip call sends a MIDI clip. */
export interface NoteEdits {
  notationString?: string;
  transformString?: string;
  preTransformString?: string;
  context: Partial<ToolContext>;
}

/** What a clip reads: notes and transforms, or its transforms alone. */
type ReadKind = "notes" | "transforms" | "audio";

/**
 * Parse a clip's note edits, in the meter this update leaves it in, before
 * its first write, so one that can't be read leaves the clip untouched. Every
 * string sent must parse: whether any notes will be left to transform isn't
 * known yet.
 * @param edits - The clip's note edits
 * @param edits.notationString - New notes to merge, if sent
 * @param edits.transformString - Transforms applied after the merge, if sent
 * @param edits.preTransformString - Transforms applied before the merge, if sent
 * @param edits.context - Per-request context, for the notation in use
 * @param timeSigNumerator - The clip's meter numerator after this update
 * @param timeSigDenominator - The clip's meter denominator after this update
 * @param clipType - The kind of clip the transforms will run on
 */
export function parseNoteEdits(
  { notationString, transformString, preTransformString, context }: NoteEdits,
  timeSigNumerator: number,
  timeSigDenominator: number,
  clipType: "midi" | "audio" = "midi",
): void {
  if (notationString != null) {
    parseNotation(notationString, {
      notation: context.notation,
      timeSigNumerator,
      timeSigDenominator,
    });
  }

  for (const transforms of [preTransformString, transformString]) {
    if (transforms) {
      tryParseTransform(
        transforms,
        timeSigDenominator,
        timeSigNumerator,
        clipType,
      );
    }
  }
}

/**
 * Refuse note edits that can't be read, before any clip is cut, moved or
 * written. Each distinct meter the clips will have is parsed once per kind of
 * clip, because a transform's time range depends on the meter. An audio, step
 * sequencer or envelope clip ignores notes, so only its transforms are parsed;
 * one that can't be read is refused as it would be for a notes clip.
 *
 * A syntax error, or an argument mistake that holds in every meter, always
 * refuses the call. An error in only some meters (a bar|beat range, a constant
 * that mixes note values or bar lengths with other terms) is that clip's own
 * problem, reported back so the caller can skip it, unless one of the clips that
 * fails is `strict`: a cut can't be undone. See {@link failuresByMeter}.
 * @param clips - The clips the call will update
 * @param edits - The call's note edits
 * @param meterOf - A clip's meter once this call has updated it
 * @param strictFor - Whether a failure must refuse the call for this clip
 * @returns Why each clip whose own meter can't read the edits can't be updated,
 *   by clip id
 */
export function refuseNoteEditsByMeter(
  clips: LiveAPI[],
  edits: NoteEdits,
  meterOf: (clip: LiveAPI) => TimeSignature,
  strictFor: (clip: LiveAPI) => boolean,
): Map<string, string> {
  const { notationString, transformString, preTransformString } = edits;

  const unreadable = new Map<string, string>();

  if (!hasNoteEdits(notationString, transformString, preTransformString)) {
    return unreadable;
  }

  // Keyed by meter and by what the clip reads, so a clip that ignores notes
  // isn't failed by the notes clips of the same meter.
  const groups = new Map<
    string,
    { meter: TimeSignature; strict: boolean; kind: ReadKind }
  >();
  const keyById = new Map<string, string>();

  for (const clip of clips) {
    const kind = readKind(clip);
    const meter = meterOf(clip);
    const key = `${meter.timeSigNumerator}/${meter.timeSigDenominator} ${kind}`;
    const group = groups.get(key) ?? { meter, strict: false, kind };

    group.strict ||= strictFor(clip);
    groups.set(key, group);
    keyById.set(clip.id, key);
  }

  const failed = failuresByMeter(groups, ({ meter, kind }) => {
    parseNoteEdits(
      kind === "notes" ? edits : { ...edits, notationString: undefined },
      meter.timeSigNumerator,
      meter.timeSigDenominator,
      kind === "audio" ? "audio" : "midi",
    );
  });

  for (const [id, key] of keyById) {
    if (failed.has(key)) {
      unreadable.set(id, errorMessage(failed.get(key)));
    }
  }

  return unreadable;
}

/**
 * What a clip reads of a call's note edits.
 * @param clip - The clip
 * @returns "audio", "transforms" for a MIDI clip that ignores notes, or "notes"
 */
function readKind(clip: LiveAPI): ReadKind {
  if ((clip.getProperty("is_audio_clip") as number) > 0) {
    return "audio";
  }

  return noNotesReason(clip) == null ? "notes" : "transforms";
}
