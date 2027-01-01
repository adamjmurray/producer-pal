// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

// What one target's update has to say, for its own result entry.
// The helpers that find out collect it here and the loop that wrote the entry
// puts it on. A caller with no entry to put it on passes nothing, and the note
// goes to the Max console instead.

import { emitWarning } from "#src/shared/max/v8-max-console.ts";
import {
  type EntryWithDetail,
  appendDetail,
  isSuperseded,
  joinDetails,
} from "#src/tools/shared/helpers/entry-details.ts";

/**
 * That a write cost something its automation. Said every time: Live can't
 * always tell whether it had any (not while its track plays from Session).
 * @param what - What lost it, as the entry's reader knows it ("the device")
 * @returns The phrase
 */
export const automationGone = (what: string): string =>
  `any automation on ${what} is gone`;

/**
 * That a copy came without the original's automation, which the original still
 * has. Said every time, for the same reason.
 * @param what - What was copied, as the entry's reader knows it ("the device")
 * @returns The phrase
 */
export const automationNotCopied = (what: string): string =>
  `any automation on ${what} wasn't copied`;

/** What became of a device a new one took the place of. */
export const OLD_AUTOMATION_GONE = automationGone("the old device");

/** That the target is a new device now, and what that cost. */
export const REPLACED_DEVICE = `replaced the device with a new one (new id); ${OLD_AUTOMATION_GONE}`;

/** What one target's update has to say beyond its own result. */
export interface TargetNotes {
  /** What the entry should say, in the order it was found out */
  said: string[];
  /** Params the call sent that did nothing here, so they stop counting as
   * work asked of the target */
  refused: string[];
  /** Nested lists none of whose writes landed. Said only when that leaves the
   * target with nothing, since the list's own entries already say it. */
  unlanded: string[];
  /** Set when the call changed the Set on the way to work that then failed (a
   * swapped or created instrument): a throw would claim nothing changed. */
  altered?: true;
  /** Told what the write has changed so far, so a later throw can say what
   * landed. Left out where the caller keeps no entry for this write. */
  landed?: (phrase: string) => void;
}

/** One nested write's entry: a send, a param, an action. */
interface NestedEntry {
  ok?: false;
  detail?: string;
}

/**
 * The collector one target reports through.
 * @param landed - Told each change as it lands, when the caller needs them
 * @returns An empty collector
 */
export function newTargetNotes(landed?: (phrase: string) => void): TargetNotes {
  return landed == null
    ? { said: [], refused: [], unlanded: [] }
    : { said: [], refused: [], unlanded: [], landed };
}

/**
 * Say that a write has changed Live, right after it did. A throw later in the
 * target's turn then keeps its entry and names what already landed.
 * @param notes - What the target has to say; undefined when there's no entry
 * @param phrase - What landed, in a few words ("name")
 */
export function noteLanded(
  notes: TargetNotes | undefined,
  phrase: string,
): void {
  notes?.landed?.(phrase);
}

/**
 * Note something the target's entry should say, where the work landed anyway.
 * @param notes - What the target has to say, added to; undefined warns instead
 * @param detail - What happened, as the entry will read it
 */
export function noteTarget(
  notes: TargetNotes | undefined,
  detail: string,
): void {
  if (notes == null) {
    emitWarning(detail);
  } else {
    notes.said.push(detail);
  }
}

/**
 * Note params the call sent that did nothing to this target. Naming them is
 * what makes a refusal stick: a param the call sent counts as work asked of the
 * target, so an ignored one has to stop counting or the target looks updated.
 * @param notes - What the target has to say, added to; undefined warns instead
 * @param params - The params that did nothing
 * @param detail - What happened instead, as the entry will read it
 */
export function refuseTargetWork(
  notes: TargetNotes | undefined,
  params: readonly string[],
  detail: string,
): void {
  noteTarget(notes, detail);
  notes?.refused.push(...params);
}

/**
 * Mark that the call changed the Set for this target, so the target keeps its
 * entry even if nothing it asked for landed. It also says what landed, so a
 * later throw names it: every change made this way is journaled.
 * @param notes - What the target has to say; undefined when there's no entry
 * @param phrase - What changed, in a few words ("pad chain made")
 */
export function noteSetAltered(
  notes: TargetNotes | undefined,
  phrase: string,
): void {
  if (notes != null) {
    notes.altered = true;
    noteLanded(notes, phrase);
  }
}

/**
 * Count a nested list as refused when none of its writes landed, so a target
 * asked for nothing else is a skip that names each failure.
 * @param notes - What the target has to say, added to
 * @param params - The params that asked for these writes
 * @param noun - One write, singular ("send")
 * @param entries - Every write in the list, landed or not
 * @param name - How the detail names one entry
 */
export function refuseIfNoneLanded<T extends object>(
  notes: TargetNotes,
  params: readonly string[],
  noun: string,
  entries: readonly T[],
  name: (entry: T) => string,
): void {
  // An entry a later one overrides wrote nothing either.
  const failed = (entry: T): boolean =>
    (entry as NestedEntry).ok === false || isSuperseded(entry);

  if (entries.length === 0 || !entries.every(failed)) {
    return;
  }

  notes.refused.push(...params);
  notes.unlanded.push(`no ${noun} landed — ${failureList(entries, name)}`);
}

/**
 * Each failure with its entry's name, or the reason once when every entry
 * shares it: a whole-list refusal would otherwise repeat it per entry.
 * @param entries - The failed entries
 * @param name - How the detail names one entry
 * @returns The failures, for after "no ... landed — "
 */
function failureList<T extends object>(
  entries: readonly T[],
  name: (entry: T) => string,
): string {
  const details = entries.map((entry) => (entry as NestedEntry).detail);

  if (entries.length > 1 && details.every((detail) => detail === details[0])) {
    return `all ${entries.length}: ${details[0]}`;
  }

  return entries
    .map((entry, index) => `"${name(entry)}": ${details[index]}`)
    .join("; ");
}

/**
 * Put everything a target's update had to say onto its entry.
 * @param entry - The target's entry, added to in place
 * @param notes - What the target has to say
 * @param asked - What the call asked of this target
 * @returns The entry
 * @throws Error when the refusals were everything the call asked, so nothing
 *   landed and the entry is a skip (a lone target throws outright)
 */
export function reportTargetNotes<T extends EntryWithDetail>(
  entry: T,
  notes: TargetNotes,
  asked: object,
): T {
  const detail = joinDetails(notes.said);

  if (detail == null && notes.unlanded.length === 0) {
    return entry;
  }

  if (notes.altered !== true && !askedAnythingElse(asked, notes.refused)) {
    throw new Error(joinDetails([...notes.said, ...notes.unlanded]));
  }

  if (detail != null) {
    appendDetail(entry, detail);
  }

  return entry;
}

/**
 * Whether the call asked this target for anything beyond the refused params.
 * Read off the args themselves, so a param added later counts as work by
 * default instead of quietly turning a hit into a skip. `force` never does: it
 * modifies a `params` write rather than asking for anything.
 * @param asked - What the call asked of this target
 * @param refused - The params that did nothing to it
 * @returns True when something else was asked for
 */
export function askedAnythingElse(asked: object, refused: string[]): boolean {
  return Object.entries(asked).some(
    ([key, value]: [string, unknown]) =>
      key !== "force" && isParamSent(value) && !refused.includes(key),
  );
}

/**
 * Whether the call actually asked for this param.
 * @param value - Parameter value
 * @returns True unless it is absent or an empty list
 */
export function isParamSent(value: unknown): boolean {
  return value != null && !(Array.isArray(value) && value.length === 0);
}
