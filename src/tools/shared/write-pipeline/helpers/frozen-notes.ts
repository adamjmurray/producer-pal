// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { livePath } from "#src/shared/live-api-path-builders.ts";
import {
  type EntryWithDetail,
  appendDetail,
} from "#src/tools/shared/helpers/entry-details.ts";
import { isFrozenTrack } from "#src/tools/shared/arrangement/tracks/frozen-track.ts";
import {
  type AnyEntry,
  type AppliedTarget,
  type Outcome,
  type Target,
  type WriteSpec,
} from "../write-pipeline-types.ts";

/** The fields of an entry that say where its object is. */
interface PlacedEntry extends EntryWithDetail {
  id?: string;
  path?: string;
  deletedPath?: string;
}

/**
 * A frozen track plays its freeze audio, so a change to what Live rendered into
 * it isn't heard. Say so on the entry of each such target, by the track the entry
 * puts it on: a device moved off a frozen track gets nothing.
 *
 * Runs after the writes, which have already changed Live: a lookup that throws
 * leaves its entry as it was.
 * @param unheardWhenFrozen - The tool's hook
 * @param run - What the call has to go on
 * @param run.targets - The call's targets, in the order named
 * @param run.checked - What the tool's check found
 * @param run.entries - One entry per target; changed in place
 * @param run.outcomes - What happened to each target
 * @param run.landed - What each target's write said it changed
 */
export function noteFrozenTracks<P, Checked, E extends object>(
  unheardWhenFrozen: WriteSpec<
    unknown,
    unknown,
    P,
    Checked,
    E
  >["unheardWhenFrozen"],
  run: {
    targets: Array<Target<P>>;
    checked: Checked;
    entries: Array<AnyEntry<E>>;
    outcomes: Outcome[];
    landed: Array<readonly string[]>;
  },
): void {
  if (unheardWhenFrozen == null) {
    return;
  }

  const { targets, checked, entries, outcomes, landed } = run;
  const frozen = new Map<number, boolean>();

  for (const [index, target] of targets.entries()) {
    if (
      outcomes[index] !== "written" ||
      !unheardWhenFrozen(
        target as AppliedTarget<P>,
        checked,
        entries[index] as object,
        landed[index] as readonly string[],
      )
    ) {
      continue;
    }

    const entry = entries[index] as PlacedEntry;

    try {
      const trackIndex = trackIndexOf(entry);

      if (trackIndex != null && isFrozenAt(trackIndex, frozen)) {
        appendDetail(
          entry,
          `track t${trackIndex} is frozen: not heard until the user unfreezes it`,
        );
      }
    } catch {
      // The entry is right as far as it goes; the note only adds to it.
    }
  }
}

// --- Helpers below main export ---

/**
 * The regular track an entry's object is on, or was on when it was deleted.
 * @param entry - The entry
 * @returns The track's index, or null when it is on no regular track
 */
function trackIndexOf(entry: PlacedEntry): number | null {
  const path = entry.path ?? entry.deletedPath;

  if (path != null) {
    const index = /^t(\d+)/.exec(path)?.[1];

    return index == null ? null : Number(index);
  }

  return entry.id == null ? null : LiveAPI.from(entry.id).trackIndex;
}

/**
 * Whether a track is frozen, asked once per track per call.
 * @param trackIndex - The track's index
 * @param known - What the call has asked so far, added to
 * @returns True when it is frozen
 */
function isFrozenAt(trackIndex: number, known: Map<number, boolean>): boolean {
  const seen = known.get(trackIndex);

  if (seen != null) {
    return seen;
  }

  const frozen = isFrozenTrack(LiveAPI.from(livePath.track(trackIndex)));

  known.set(trackIndex, frozen);

  return frozen;
}
