// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// A copy Live's arrangement duplicate can't make, re-created from the clip's
// notes or sample: onto a take lane, or off one onto the main lane.

import { errorMessage } from "#src/shared/error-message.ts";
import { joinDetails } from "#src/tools/shared/helpers/entry-details.ts";
import {
  PartialRecreateError,
  recreateClip,
  recreatedClipLosses,
  recreateLossesNote,
} from "#src/tools/shared/clip/recreate-clip.ts";
import { isSpanLoss } from "#src/tools/shared/clip/arrangement-span.ts";
import { withoutWriteEffects } from "#src/tools/shared/arrangement/helpers/arrangement-write-effects.ts";
import { withLandedColor } from "../minimal-clip-info.ts";
import { parseArrangementLength, resizeCopy } from "./arrangement-length.ts";
import { type CopyAttempt, type CopyOptions } from "./duplicate-one-copy.ts";
import { recreatedCutShort } from "./plan/copy-plan.ts";
import { copySourceRange } from "./source-range/copy-source-range.ts";
import { recreateSourceRange } from "./source-range/recreate-source-range.ts";

/** Where a re-created copy lands: a take lane, or the main lane it was lifted to. */
export type RecreateKind = "take-lane" | "promoted";

/** What a copy collects as it goes. */
interface CopyNotes {
  /** What the re-creates lost */
  losses: string[];
  /** Says a scratch clip couldn't be removed */
  report: (message: string) => void;
  /** Everything said so far, for the entry */
  left: string[];
}

/** A re-created clip, and what is left to say about it. */
interface RecreatedClip {
  clip: LiveAPI;
  /** Whether the copy is still to be sized to the length asked for */
  resize: boolean;
  /** What a range's edges did to the notes */
  edgeNotes: string[];
}

/**
 * Re-creates one copy, then resizes it to any arrangementLength sent. A refusal
 * goes on the destination's own entry so the rest of a multi-position call
 * still lands.
 *
 * A failure after the clip was created still leaves a real, partial clip at
 * the destination ({@link PartialRecreateError}), which says so: reporting the
 * create as "failed" would be wrong when something is actually there. Unlike
 * the move path this feeds into no delete, so there's no "original was kept"
 * half to add — the source was never at risk.
 *
 * A `sourceStart` is cut from a trimmed copy in the holding area first, since a
 * re-create is always of a whole clip. So is a whole copy asked for less than
 * the clip: made at the clip's length and shrunk after, it would clear
 * everything in that length first.
 * @param options - Everything the copy needs
 * @param destination - The TakeLane, or the Track for a promoted copy
 * @param kind - What to call this copy in the reason
 * @param offsetBeats - Beats of the source a `sourceStart` leaves off the front
 * @returns The created clip, or why this destination got none
 */
export async function recreateCopy(
  options: CopyOptions,
  destination: LiveAPI,
  kind: RecreateKind,
  offsetBeats: number,
): Promise<CopyAttempt> {
  // Seeded with what a re-create is known to cost this source, then added to
  // with anything the copy itself turned out to lose.
  const losses = recreatedClipLosses(options.object);
  // Scratch clips that couldn't be removed are said on the entry too.
  const left: string[] = [];
  const notes: CopyNotes = {
    losses,
    left,
    report: (message) => {
      left.push(message);
    },
  };
  const cutShort =
    offsetBeats === 0 &&
    recreatedCutShort(
      options.object,
      options.arrangementLength,
      options.songTimeSigNumerator,
      options.songTimeSigDenominator,
      kind === "take-lane",
    );
  let made: RecreatedClip;

  try {
    if ((offsetBeats > 0 || cutShort) && kind === "promoted") {
      return await promoteRange(
        options,
        destination,
        offsetBeats,
        notes,
        cutShort,
      );
    }

    made =
      offsetBeats > 0 || cutShort
        ? recreateRange(options, destination, offsetBeats, notes, cutShort)
        : {
            clip: recreateClip(
              options.object,
              destination,
              options.startBeats,
              options.name,
              options.color,
              losses,
              options.context,
            ),
            resize: options.arrangementLength != null,
            edgeNotes: [],
          };
  } catch (error) {
    return failedCopy(error, options, kind, left, cutShort);
  }

  const { clip } = made;
  const resized =
    made.resize && options.arrangementLength != null
      ? await resizeRecreatedCopy(clip, options.arrangementLength, options)
      : null;
  // The source's length no longer matters once the copy is sized as asked. A
  // lane clip cut from a piece is not resized: its loss is its own length.
  const kept =
    resized == null ? losses : losses.filter((loss) => !isSpanLoss(loss));

  // The clip exists, so a failure describing it is on its entry, not a refusal.
  return {
    copy: withLandedColor(clip, options.color, (landed) =>
      joinDetails([
        landedNote(kind, kept),
        ...made.edgeNotes,
        resized?.detail,
        ...left,
        landed,
      ]),
    ),
  };
}

// --- Helpers below main exports ---

/**
 * Re-create a range of the source on a take lane.
 * @param options - Everything the copy needs
 * @param lane - The take lane
 * @param offsetBeats - Beats of the source the copy leaves off its front
 * @param notes - What the copy collects
 * @param whole - Whether this is a whole clip cut short, not a range
 * @returns The lane clip
 */
function recreateRange(
  options: CopyOptions,
  lane: LiveAPI,
  offsetBeats: number,
  notes: CopyNotes,
  whole: boolean,
): RecreatedClip {
  const {
    clip,
    grows,
    notes: edgeNotes,
  } = recreateSourceRange({
    source: options.object,
    track: mainTrack(options),
    lane,
    startBeats: options.startBeats,
    offsetBeats,
    lengthBeats: askedLength(options),
    name: options.name,
    color: options.color,
    losses: notes.losses,
    report: notes.report,
    context: options.context,
    whole,
  });

  return { clip, resize: grows, edgeNotes };
}

/**
 * Copy a range of a take-lane clip to the main lane, through a stand-in.
 * @param options - Everything the copy needs
 * @param track - The track the copy lands on
 * @param offsetBeats - Beats of the source the copy leaves off its front
 * @param notes - What the copy collects
 * @param whole - Whether this is a whole clip cut short, not a range
 * @returns The copy, which is already sized as asked
 */
async function promoteRange(
  options: CopyOptions,
  track: LiveAPI,
  offsetBeats: number,
  notes: CopyNotes,
  whole: boolean,
): Promise<CopyAttempt> {
  const copy = await copySourceRange({
    source: options.object,
    track,
    startBeats: options.startBeats,
    offsetBeats,
    lengthBeats: askedLength(options),
    meter: {
      numerator: options.songTimeSigNumerator,
      denominator: options.songTimeSigDenominator,
    },
    name: options.name,
    color: options.color,
    losses: notes.losses,
    report: notes.report,
    context: options.context,
    whole,
  });

  // A clip was placed before the copy went missing, and a scratch clip may be
  // left: the Set changed, so this isn't a plain skip.
  if (copy == null) {
    return {
      refused: ["Live made no copy there", ...notes.left].join("; "),
      changed: true,
    };
  }

  // On the entry itself: a copy would lose the span recorded for it.
  copy.detail = joinDetails([
    landedNote("promoted", notes.losses),
    copy.detail,
    ...notes.left,
  ]);

  return { copy };
}

/**
 * @param options - Everything the copy needs
 * @returns The arrangementLength in beats, or undefined for the rest of the clip
 */
function askedLength(options: CopyOptions): number | undefined {
  return options.arrangementLength == null
    ? undefined
    : parseArrangementLength(
        options.arrangementLength,
        options.songTimeSigNumerator,
        options.songTimeSigDenominator,
      );
}

/**
 * @param options - Everything the copy needs
 * @returns The track the copy is made on
 */
function mainTrack(options: CopyOptions): LiveAPI {
  return options.tracks.get(options.target.trackIndex) as LiveAPI;
}

/**
 * What a copy that threw says. A clip that landed is reported, with what it
 * cost; calling it a refusal would lose a clip the caller has to know about.
 * @param error - What the copy threw
 * @param options - Everything the copy needs
 * @param kind - What to call this copy in the reason
 * @param left - Scratch clips that couldn't be removed
 * @param cutShort - Whether the copy was made at the length asked for
 * @returns The partial clip, or the reason there is none
 */
function failedCopy(
  error: unknown,
  options: CopyOptions,
  kind: RecreateKind,
  left: string[],
  cutShort: boolean,
): CopyAttempt {
  if (error instanceof PartialRecreateError) {
    return {
      copy: withLandedColor(error.partialClip, options.color, (landed) =>
        joinDetails([
          `the ${kind} copy is incomplete (${error.message})`,
          options.arrangementLength == null || cutShort
            ? undefined
            : "not resized",
          ...left,
          landed,
        ]),
      ),
    };
  }

  // A scratch clip left behind means the Set changed, though no copy landed.
  return {
    refused: [`the ${kind} copy failed: ${errorMessage(error)}`, ...left].join(
      "; ",
    ),
    ...(left.length > 0 && { changed: true as const }),
  };
}

/**
 * Resize a re-created copy the way update-clip resizes any arrangement clip.
 * What the resize overwrote is left out: the call's ledger reports it for the
 * whole copy.
 * @param clip - The copy
 * @param arrangementLength - The length asked for
 * @param options - Everything the copy needs
 * @returns What the resize said about the copy
 */
async function resizeRecreatedCopy(
  clip: LiveAPI,
  arrangementLength: string,
  options: CopyOptions,
): Promise<{ detail?: string }> {
  const [entry] = await resizeCopy(
    clip.id,
    arrangementLength,
    undefined,
    undefined,
    options.context,
  );

  return { detail: withoutWriteEffects(entry?.detail) };
}

/**
 * How a re-created copy got where it is, and what that cost. Live's arrangement
 * duplicate can make neither move, so the copy's own entry says so.
 * @param kind - Which re-create this was
 * @param losses - What the re-create lost
 * @returns The note for the entry
 */
function landedNote(kind: RecreateKind, losses: string[]): string {
  const cost = recreateLossesNote([...new Set(losses)]);

  return kind === "take-lane"
    ? `re-created on the take lane${cost}`
    : `promoted to the main lane by re-creating it${cost}`;
}
