// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

// A pad's entry names chains, and another target of the call can move those
// chains or replace the rack. So each entry is finished once every target ran.

import {
  layeredPadDetail,
  padPathOnRack,
} from "#src/tools/shared/device/helpers/pads/layered-pad-detail.ts";
import {
  type DrumPadGroup,
  chainsForInNote,
} from "#src/tools/shared/device/helpers/path/device-drumpad-navigation.ts";
import {
  type EntryWithDetail,
  appendDetail,
} from "#src/tools/shared/helpers/entry-details.ts";
import {
  idIsGone,
  objectIsGone,
} from "#src/tools/shared/write-pipeline/object-is-gone.ts";
import { type Outcome } from "#src/tools/shared/write-pipeline/write-pipeline-types.ts";
import { writtenContainer } from "./resolve-device-target.ts";

/** What an entry says once a later target deleted what it names. */
export const REPLACED_LATER =
  "no longer exists: a later target in this call replaced it";

/** The pad a target's entry is about: where its chains landed, or the pad
 * itself when they didn't move. */
export interface PadSeat {
  rackId: string;
  /** The pad's MIDI note, -1 for the catch-all */
  note: number;
  /** How the entry names the pad. A nested rack's pads have no id. */
  pad: { id?: string; path?: string };
  /** The target's first chain, to focus a pad that has no id */
  firstChainId?: string;
  /** The chains moved here so far, absent when nothing moved */
  chainIds?: string[];
  /** The other chains already here, for a move that layers with them. Empty
   * when its own were all here already. */
  occupantIds: string[];
  /** Chains an earlier target had already moved off the pad */
  movedOffIds?: string[];
  /** Whether any of the target's settings, a move aside, reached its chains */
  reachedChains?: boolean;
}

/** A pad's entry, or a moved layer's. */
interface PadEntry extends EntryWithDetail {
  id?: string;
  path?: string;
  /** A whole pad's entry only */
  chainIds?: string[];
}

/**
 * Finish the entries of pads and moved layers, once every target has run.
 * @param entries - The call's entries, by target
 * @param seats - The pad each such entry is about, by target
 * @param outcomes - What happened to each target; only a written one's entry
 *   is about its pad
 */
export function settlePadEntries(
  entries: object[],
  seats: ReadonlyMap<number, PadSeat>,
  outcomes: Outcome[],
): void {
  for (const [index, seat] of seats) {
    if (outcomes[index] === "written") {
      settlePadEntry(entries[index] as PadEntry, seat);
    }
  }
}

/**
 * The pad a target names, before anything moves its chains.
 * @param group - The pad and the chains it held when the call began
 * @param path - The pad's path, as the call spelled it
 * @returns The pad, for its entry
 */
export function homeSeat(group: DrumPadGroup, path: string): PadSeat {
  const { rackId, note, pad, chains } = group;

  return {
    rackId,
    note,
    // An id is looked up for its path once the call is done.
    pad: pad == null ? { path } : { id: pad.id },
    firstChainId: chains[0]?.id,
    occupantIds: [],
    movedOffIds: chains
      .filter((chain) => chain.getProperty("in_note") !== note)
      .map(({ id }) => id),
  };
}

/**
 * How an entry names its pad, and the chains moved there.
 * @param seat - The pad
 * @returns The entry's fields
 */
export function padAddress(seat: PadSeat): Record<string, unknown> {
  const { pad, chainIds } = seat;

  return { ...pad, ...(chainIds != null && { chainIds: [...chainIds] }) };
}

// --- Helpers below main exports ---

/**
 * Finish one entry.
 * @param entry - The entry, updated in place
 * @param seat - The pad it is about
 */
function settlePadEntry(entry: PadEntry, seat: PadSeat): void {
  const { rackId, note, occupantIds, chainIds = [] } = seat;

  // Nothing to correct: the entry's id gives its path, and it lists no chains.
  if (entry.id != null && entry.chainIds == null && occupantIds.length === 0) {
    return;
  }

  const rack = LiveAPI.from(rackId);

  // A later target's preset can replace the rack. A pad with an id was found
  // missing by it already.
  if (!rack.exists()) {
    if (entry.id == null) {
      appendDetail(entry, REPLACED_LATER);
    }

    return;
  }

  // A nested rack's pad has no id to look its path up by.
  if (entry.id == null) {
    entry.path = nestedPadPath(rack, seat);
  }

  const onPad = new Set(
    chainsForInNote(rack, note)
      .filter((chain) => !objectIsGone(chain))
      .map(({ id }) => id),
  );

  if (entry.chainIds != null) {
    dropGoneChains(entry, entry.chainIds, onPad, seat);
  }

  const detail = occupantIds.some((id) => onPad.has(id))
    ? layeredPadDetail(rack, note, chainIds, "move")
    : undefined;

  if (detail != null) {
    appendDetail(entry, detail);
  }
}

/**
 * The path of a pad with no id: as the call spelled it, while that still names
 * the pad. A rack-relative drum chain (`t0/d0/c0/d0/pD1`) is a spelling being
 * retired, so it is answered with the pad one.
 * @param rack - The pad's rack
 * @param seat - The pad, with the path it had at its turn
 * @returns The path now
 */
function nestedPadPath(rack: LiveAPI, seat: PadSeat): string {
  const derived = padPathOnRack(rack, seat.note);
  const { path } = seat.pad;

  // The derived path names every drum chain by its pad, so a spelling with
  // fewer pads named one by its index.
  return path != null &&
    padCount(path) === padCount(derived) &&
    writtenContainer(path)?.container()?.id === rack.id
    ? path
    : derived;
}

/**
 * How many pads a path goes through, its own included.
 * @param path - A pad path
 * @returns The count
 */
function padCount(path: string): number {
  return path.split("/").filter((segment) => segment.startsWith("p")).length;
}

/**
 * Take off a pad's entry the chains no longer on it, and say what became of
 * them.
 * @param entry - The pad's entry
 * @param chainIds - The chains it lists
 * @param onPad - Ids of the chains on the pad now
 * @param seat - The pad
 */
function dropGoneChains(
  entry: PadEntry,
  chainIds: string[],
  onPad: ReadonlySet<string>,
  seat: PadSeat,
): void {
  const { movedOffIds = [], reachedChains } = seat;
  const off = chainIds.filter((id) => !onPad.has(id));

  if (off.length === 0) {
    return;
  }

  entry.chainIds = chainIds.filter((id) => onPad.has(id));

  const moved = off.filter((id) => !idIsGone(id));
  const earlier = moved.filter((id) => movedOffIds.includes(id)).length;
  const later = moved.length - earlier;
  const deleted = off.length - moved.length;

  if (earlier > 0) {
    // The write went to every chain the pad held when the call began.
    const reached =
      reachedChains === true
        ? `, where this target's settings still reached ${earlier === 1 ? "it" : "them"}`
        : "";

    appendDetail(entry, `an earlier ${movedAway(earlier)}${reached}`);
  }

  if (later > 0) {
    appendDetail(entry, `a later ${movedAway(later)}`);
  }

  if (deleted > 0) {
    appendDetail(
      entry,
      deleted === 1
        ? `1 of its chains ${REPLACED_LATER}`
        : `${deleted} of its chains no longer exist: a later target in this call replaced them`,
    );
  }
}

/**
 * What a target that moved a pad's chains did.
 * @param count - How many it moved
 * @returns The words, for after "an earlier" or "a later"
 */
function movedAway(count: number): string {
  return `target in this call moved ${count} of its chains to another pad`;
}
