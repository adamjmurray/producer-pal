// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// Moving a drum chain onto another pad. Live has no move for this — a pad is
// just an in_note, so the "move" is a re-map — which is why it resolves the
// destination by path rather than by object.

import { noteNameToMidi } from "#src/shared/pitch.ts";
import {
  layeredPadDetail,
  padPathOnRack,
} from "#src/tools/shared/device/helpers/pads/layered-pad-detail.ts";
import {
  type EntryWithDetail,
  appendDetail,
} from "#src/tools/shared/helpers/entry-details.ts";
import {
  type TargetNotes,
  noteLanded,
  refuseTargetWork,
} from "#src/tools/shared/helpers/target-notes.ts";
import {
  chainsForInNote,
  findDrumPadByNote,
} from "#src/tools/shared/device/helpers/path/device-drumpad-navigation.ts";
import { nothingAtPath } from "#src/tools/shared/device/helpers/path/device-path-to-live-api.ts";
import {
  resolveDrumPadFromPath,
  resolvePathToLiveApi,
} from "#src/tools/shared/device/helpers/path/insertion-path.ts";

/** Where a target's drum chains landed, for its entry and the call's settle. */
export interface PadLanding {
  rackId: string;
  /** The other chains already on that pad, for a move that layers with them.
   * Empty when its own were all there already. */
  occupantIds: string[];
  /** The note they landed on */
  note: number;
  /** The pad there. A nested rack's pads have no id. */
  pad: { id?: string; path: string };
  /** The chains moved so far */
  chainIds: string[];
}

/**
 * Move drum chains to a different pad by updating their in_note
 * @param chains - The chains to move, all on one pad of one rack
 * @param toPath - Target drum pad path
 * @param notes - What the pad's entry has to say, added to
 * @param onLanding - Told where the chains landed as each one does, so a throw
 *   partway leaves it known
 */
export function moveDrumChainToPath(
  chains: LiveAPI[],
  toPath: string,
  notes: TargetNotes,
  onLanding?: (landing: PadLanding) => void,
): void {
  const chain = chains[0] as LiveAPI;
  const drumRackPath = chain.path.replace(/ chains \d+$/, "");
  const targetNote = targetPadNote(toPath, drumRackPath, notes);

  if (targetNote == null) {
    return;
  }

  // The path grammar refuses a note name with no MIDI value, so the only pad
  // that isn't a note is the catch-all. Live 12.4.3 clamps a drum chain's
  // in_note to 0-127, so the move can't happen and Live would refuse it
  // silently — say so instead of reporting a no-op as a move.
  if (targetNote === "*") {
    refuseTargetWork(
      notes,
      ["toPath"],
      `cannot move a drum chain to the catch-all pad "${toPath}" — ` +
        `Live has no way to set a chain to "all notes"`,
    );

    return;
  }

  const note = noteNameToMidi(targetNote) as number;
  const rack = LiveAPI.from(drumRackPath);
  const pad = findDrumPadByNote(rack, note);
  const landing: PadLanding = {
    rackId: rack.id,
    occupantIds: chains.some((c) => c.getProperty("in_note") !== note)
      ? otherChainIds(rack, note, chains)
      : [],
    note,
    pad: {
      ...(pad != null && { id: pad.id }),
      path: padPathOnRack(rack, note),
    },
    chainIds: [],
  };

  for (const moving of chains) {
    moving.set("in_note", note);
    landing.chainIds.push(moving.id);
    onLanding?.(landing);
    noteLanded(notes, "move");
  }
}

/** A moved pad's entry, or a moved layer's. */
interface PadEntry extends EntryWithDetail {
  id?: string;
  path?: string;
  /** A whole pad's entry only */
  chainIds?: string[];
}

/**
 * Finish the entries of targets whose drum chains moved to another pad, once
 * every target has run: a later one may move the destination's chains away, or
 * fail to, or move these chains on.
 * @param entries - The call's entries, by target
 * @param landings - Where each target's chains landed, by target
 */
export function settlePadMoves(
  entries: object[],
  landings: ReadonlyMap<number, PadLanding>,
): void {
  for (const [index, { rackId, occupantIds, note, chainIds }] of landings) {
    const entry = entries[index] as PadEntry;
    const rack = LiveAPI.from(rackId);

    // A later target's preset can replace the rack.
    if (!rack.exists()) {
      continue;
    }

    // A nested rack's pad has no id to look its path up by.
    if (entry.id == null) {
      entry.path = padPathOnRack(rack, note);
    }

    const onPad = new Set(chainsForInNote(rack, note).map(({ id }) => id));

    if (entry.chainIds != null) {
      dropMovedOn(entry, entry.chainIds, onPad);
    }

    const detail = occupantIds.some((id) => onPad.has(id))
      ? layeredPadDetail(rack, note, chainIds, "move")
      : undefined;

    if (detail != null) {
      appendDetail(entry, detail);
    }
  }
}

// --- Helpers below main exports ---

/**
 * The chains on a pad other than the ones about to move there.
 * @param rack - The pad's Drum Rack
 * @param note - The pad's MIDI note
 * @param moving - The chains about to move
 * @returns The other chains' ids
 */
function otherChainIds(
  rack: LiveAPI,
  note: number,
  moving: LiveAPI[],
): string[] {
  const movingIds = new Set(moving.map(({ id }) => id));

  return chainsForInNote(rack, note)
    .map(({ id }) => id)
    .filter((id) => !movingIds.has(id));
}

/**
 * Take off a pad's entry the chains a later target moved on, and say so.
 * @param entry - The pad's entry
 * @param chainIds - The chains it lists
 * @param onPad - Ids of the chains on the pad now
 */
function dropMovedOn(
  entry: PadEntry,
  chainIds: string[],
  onPad: ReadonlySet<string>,
): void {
  const left = chainIds.filter((id) => onPad.has(id));
  const gone = chainIds.length - left.length;

  if (gone > 0) {
    entry.chainIds = left;
    appendDetail(
      entry,
      `a later target in this call moved ${gone} of its chains to another pad`,
    );
  }
}

/**
 * The pad a toPath names, when it names one in this rack. Resolution is by path
 * rather than by object so a toPath pointing at nothing (a track that doesn't
 * exist) is refused rather than read as "same rack".
 *
 * A chain or device below the pad ("t0/d0/pD1/c0", the spelling read-device
 * prints for a layered pad) still names that pad: the move is an in_note
 * re-map, so the pad is the only destination there is.
 *
 * A later pad segment ("t0/d0/pC1/c0/d0/pE1") names a nested rack's pad, and
 * that's the destination — it's a legal move whenever the nested rack is the
 * source's own.
 * @param toPath - Target drum pad path
 * @param drumRackPath - Live API path of the rack holding the source chain
 * @param notes - What the pad's entry has to say, added to
 * @returns The pad's note name, "*" for the catch-all pad, or null once the
 *   reason it can't be the destination has been noted
 */
function targetPadNote(
  toPath: string,
  drumRackPath: string,
  notes: TargetNotes,
): string | null {
  const resolved = resolvePadPath(toPath);

  if (resolved?.namesNothing != null) {
    refuseTargetWork(
      notes,
      ["toPath"],
      nothingAtPath(toPath, resolved.namesNothing, "toPath"),
    );

    return null;
  }

  if (resolved?.drumPadNote == null) {
    refuseTargetWork(
      notes,
      ["toPath"],
      `toPath "${toPath}" is not a drum pad path`,
    );

    return null;
  }

  const { liveApiPath, drumPadNote, remainingSegments } = resolved;
  const nested = lastPadIndex(remainingSegments);
  const pad =
    nested < 0
      ? { rackPath: liveApiPath, note: drumPadNote }
      : nestedPad(liveApiPath, drumPadNote, remainingSegments, nested);

  // The move is an in_note re-map within one rack, so a toPath naming a pad
  // elsewhere can't be honored. Without this it lands on that note in the
  // SOURCE rack instead — the wrong pad, reported as a success.
  if (pad?.rackPath !== drumRackPath) {
    refuseTargetWork(
      notes,
      ["toPath"],
      `toPath "${toPath}" does not name a pad in this rack, and a pad move stays within one rack; ` +
        `move the pad's device instead (update-device on the device path)`,
    );

    return null;
  }

  return pad.note;
}

/**
 * Where the last pad segment sits, so a nested rack's pad is read as the
 * destination rather than the outer pad the path opens with.
 * @param segments - Segments after the first pad
 * @returns Its index, or -1 when no pad follows
 */
function lastPadIndex(segments: string[]): number {
  for (let index = segments.length - 1; index >= 0; index--) {
    if (segments[index]?.startsWith("p")) {
      return index;
    }
  }

  return -1;
}

/**
 * The pad a nested rack's pad segment names. Path resolution stops at the first
 * pad, so the rack holding a later one is only findable by walking the live
 * objects between them.
 * @param liveApiPath - Live API path of the outermost rack
 * @param drumPadNote - Its pad the path opens with
 * @param segments - Segments after that pad
 * @param padIndex - Index of the last pad segment
 * @returns The nested rack's path and the pad's note, or null when the path
 *   reaches no rack
 */
function nestedPad(
  liveApiPath: string,
  drumPadNote: string,
  segments: string[],
  padIndex: number,
): { rackPath: string; note: string } | null {
  const { target, targetType } = resolveDrumPadFromPath(
    liveApiPath,
    drumPadNote,
    segments.slice(0, padIndex),
  );

  return target == null || targetType !== "device"
    ? null
    : { rackPath: target.path, note: (segments[padIndex] as string).slice(1) };
}

/**
 * Resolve a pad toPath, treating a path that doesn't parse as naming no pad.
 * @param toPath - Target drum pad path
 * @returns The resolved path, or null when it doesn't resolve
 */
function resolvePadPath(toPath: string) {
  try {
    return resolvePathToLiveApi(toPath, "toPath");
  } catch {
    return null;
  }
}
