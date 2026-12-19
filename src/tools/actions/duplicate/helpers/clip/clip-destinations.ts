// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// Where a clip duplicate goes. `toPath` names it — `t7[5|1]` for a spot on
// that track's arrangement, `t7/s2` for a clip slot — and the deprecated
// `toSlot` still works. An entry may name the lane, the position, or both; a
// bare `[5|1]` lands on the source clip's own track. Resolved before anything
// is created, so a bad destination fails instead of quietly landing the copy
// somewhere else.

import { warnIgnored } from "#src/shared/max/ignored-wording.ts";
import {
  takeLaneFromPath,
  type ArrangementTrack,
} from "#src/tools/shared/arrangement/helpers/take-lanes.ts";
import { resolveDestinationPositions } from "#src/tools/shared/arrangement/helpers/arrangement-destination-position.ts";
import {
  type AnySlotPosition,
  slotPositionText,
} from "#src/tools/shared/clip/slot-contents/slot-position.ts";
import {
  parseEnvelopeAwareDestinationList,
  type EnvelopeAwareDestination,
} from "#src/tools/shared/validation/helpers/clip-destination-path.ts";
import {
  slotPath,
  type ClipPath,
  type ReturnSlotPath,
} from "#src/tools/shared/validation/helpers/object-paths.ts";
import { refuseDoubledSpelling } from "#src/tools/shared/validation/doubled-spelling.ts";
import { formatObjectPath } from "#src/tools/shared/validation/object-path.ts";
import { type TargetSkip } from "#src/tools/shared/validation/lists/named-targets.ts";
import { skippedCopy } from "../minimal-clip-info.ts";
import { parseSlotList } from "#src/tools/shared/validation/position-parsing.ts";

/**
 * One arrangement destination. A null `trackIndex` is a bare `[5|1]`: the entry
 * named a position but no lane, so the copy lands on the source clip's own
 * track — the same place an omitted toPath sends it.
 */
export interface DuplicateArrangementTarget extends Omit<
  ArrangementTrack,
  "trackIndex"
> {
  trackIndex: number | null;
}

/** What the entries other sources took name, when sources split a toPath. */
export interface BesideEntries {
  /** Some entry lands on the arrangement, so a slot here is refused. */
  arrangement: boolean;
  /** Some entry carries a position, so a track here needs its own. */
  position: boolean;
}

/** A source alone in its call: nothing beside it. */
const ALONE: BesideEntries = { arrangement: false, position: false };

export interface ClipDestinations {
  destination: "session" | "arrangement";
  /**
   * Clip slots, in order, on regular or return tracks. Empty for arrangement
   * destinations.
   */
  slots: AnySlotPosition[];
  /**
   * Arrangement destinations, in order, null where the path named something
   * this call can't use. Empty means the source's own track.
   */
  arrangementTargets: (DuplicateArrangementTarget | null)[];
  /**
   * The position each entry's own `[...]` named, aligned with
   * arrangementTargets. Empty when the positions came from arrangementStart.
   */
  arrangementPositions: (string | null)[];
  /**
   * The entry each destination this call can't use in the arrangement keeps,
   * aligned with arrangementTargets: it names no copy, so it says why.
   */
  arrangementRefusals: (TargetSkip | null)[];
}

/**
 * Resolves a clip duplicate's destination from its path params.
 * @param rawToPath - Destination path(s), comma-separated for multiple
 * @param rawToSlot - Deprecated clip slot(s), trackIndex/sceneIndex format
 * @param startParam - The param that named positions, or null when none did
 * @param beside - What other sources' toPath entries name
 * @returns Where the copies go
 */
export function resolveClipDestinations(
  rawToPath: string | undefined,
  rawToSlot: string | undefined,
  startParam: string | null,
  beside: BesideEntries = ALONE,
): ClipDestinations {
  const { value: toPath, aliasValue: toSlot } = refuseDoubledSpelling({
    param: "toPath",
    value: rawToPath,
    alias: "toSlot",
    aliasValue: rawToSlot,
    noun: "destination",
  });

  if (toSlot != null) {
    return legacySlotDestinations(toSlot, startParam);
  }

  const entries = resolveDestinationPositions(
    parseEnvelopeAwareDestinationList(toPath, "toPath"),
    { paramName: "toPath" },
  );

  if (startParam != null) {
    return arrangementDestinations(entries, startParam, beside);
  }

  if (entries.length === 0) {
    throw new Error(
      'clip requires toPath — "t0/s1" for a clip slot, "t2[5|1]" for the arrangement',
    );
  }

  // A coordinate — bare or not — made the call an arrangement duplicate above,
  // so every entry left here named a lane.
  return clipSlotDestinations(
    entries.map(({ lane }) => lane as ClipPath | ReturnSlotPath),
  );
}

/**
 * Warns for an arrangementLength or sourceStart a session copy has no use for.
 * A clip gets one copy per destination (a count above 1 was refused up front),
 * and only an arrangement copy has a length or can start partway in.
 * @param destinations - Where the copies go
 * @param arrangementLength - Requested arrangement length
 * @param sourceStart - Requested start inside the clip
 */
export function warnInapplicableClipParams(
  destinations: ClipDestinations,
  arrangementLength: string | undefined,
  sourceStart?: string,
): void {
  if (destinations.destination !== "session") {
    return;
  }

  for (const [param, value] of [
    ["arrangementLength", arrangementLength],
    ["sourceStart", sourceStart],
  ] as const) {
    if (value != null) {
      warnIgnored(param, "it only applies to arrangement destinations");
    }
  }
}

// --- Helpers below main exports ---

/**
 * Resolves the deprecated toSlot param, which only ever named clip slots.
 * @param toSlot - Clip slot(s), trackIndex/sceneIndex format
 * @param startParam - The param that named positions, or null when none did
 * @returns Clip slot destinations
 */
function legacySlotDestinations(
  toSlot: string,
  startParam: string | null,
): ClipDestinations {
  // namedHiddenPath already dropped a toSlot that names nothing, so this always
  // gets at least one entry.
  const slots = parseSlotList(toSlot, "toSlot");

  // toSlot only ever named clip slots, so it can't be the arrangement
  // destination arrangementStart wants. Drop the weaker of the two rather than
  // failing the call, the way toPath does for the same conflict.
  if (startParam != null) {
    warnIgnored(
      startParam,
      "toSlot names a clip slot; " +
        'use toPath (e.g. "t2") for that track\'s arrangement',
    );
  }

  return {
    destination: "session",
    slots,
    arrangementTargets: [],
    arrangementPositions: [],
    arrangementRefusals: [],
  };
}

/**
 * Reads arrangement destination tracks off the parsed paths. A clip slot here
 * contradicts arrangementStart; warn and drop the weaker of the two
 * rather than failing the call, the way every other tool handles a position
 * that doesn't apply.
 *
 * A dropped clip slot keeps its turn as a null, because name and color are
 * counted per requested destination: removing it slides every later name onto
 * the wrong copy, and a two-destination call collapsing to one stops the
 * comma-separated values from splitting at all — Live is then handed the whole
 * string, which fails the call after a copy has already landed.
 * @param entries - Parsed clip destinations, lane and position apart
 * @param startParam - The param that named positions, for a warning
 * @param beside - What other sources' entries name: these slots are part of a
 *   mixed list, or these tracks need positions of their own
 * @returns Arrangement destinations, or session ones when only slots were named
 */
function arrangementDestinations(
  entries: EnvelopeAwareDestination[],
  startParam: string,
  beside: BesideEntries,
): ClipDestinations {
  // A coordinate is its own entry's position, so when any entry — this
  // source's or another's — carries one, every arrangement entry needs one of
  // its own: arrangementStart was refused alongside them.
  const fromPath =
    beside.position || entries.some((entry) => entry.position != null);
  const slots: AnySlotPosition[] = [];
  const arrangementTargets: (DuplicateArrangementTarget | null)[] = [];
  const arrangementRefusals: (TargetSkip | null)[] = [];
  const arrangementPositions = entries.map((entry) => entry.position);

  for (const { lane, position } of entries) {
    arrangementRefusals.push(null);

    if (lane == null) {
      arrangementTargets.push({ trackIndex: null, takeLane: null });
    } else if (lane.kind === "return-slot") {
      slots.push({
        returnIndex: lane.returnIndex,
        sceneIndex: lane.sceneIndex,
      });
      arrangementTargets.push(null);
      arrangementRefusals[arrangementRefusals.length - 1] = skippedCopy(
        formatObjectPath(lane),
        "a return-track slot can't take an arrangement copy; an envelope " +
          "clip can only go to a return-track slot",
      );
    } else if (lane.kind === "slot") {
      const slot = slotPath(lane.trackIndex, lane.sceneIndex);

      slots.push({ trackIndex: lane.trackIndex, sceneIndex: lane.sceneIndex });
      arrangementTargets.push(null);
      arrangementRefusals[arrangementRefusals.length - 1] = skippedCopy(
        slot,
        "a clip slot can't take an arrangement copy; " +
          `name a track's arrangement instead, as "t${lane.trackIndex}[5|1]"`,
      );
    } else {
      if (fromPath && position == null) {
        throw noPositionError(lane);
      }

      arrangementTargets.push({
        trackIndex: lane.trackIndex,
        takeLane: takeLaneFromPath(lane),
      });
    }
  }

  if (slots.length === 0) {
    return {
      destination: "arrangement",
      slots: [],
      arrangementTargets,
      arrangementPositions,
      arrangementRefusals,
    };
  }

  const named = slots.map(slotPositionText).join(", ");

  // toPath names where the copy goes; arrangementStart only says where on a
  // track. With nothing but clip slots, across every source, the position has
  // no track to apply to, so toPath is the one that survives. A coordinate
  // can't reach here: a clip slot has no room for one.
  if (
    !beside.arrangement &&
    arrangementTargets.every((target) => target == null)
  ) {
    warnIgnored(
      startParam,
      `toPath "${named}" names a clip slot; ` +
        'use "t<track>" for that track\'s arrangement',
    );

    return {
      destination: "session",
      slots,
      arrangementTargets: [],
      arrangementPositions: [],
      arrangementRefusals: [],
    };
  }

  // Each slot entry says so on its own entry in the result; nothing warns.
  return {
    destination: "arrangement",
    slots: [],
    arrangementTargets,
    arrangementPositions,
    arrangementRefusals,
  };
}

/**
 * Refuses an arrangement entry with no position, on a toPath whose other
 * entries carry one. Nothing else can supply it: arrangementStart beside a
 * coordinate is refused before the call starts.
 * @param lane - The lane the entry named
 * @returns The error to throw
 */
function noPositionError(lane: ClipPath): Error {
  const named = formatObjectPath(lane);

  return new Error(
    `toPath "${named}" names no position; add one, as "${named}[5|1]"`,
  );
}

/**
 * Reads clip slots off the parsed paths.
 * @param paths - Parsed clip destination paths
 * @returns Clip slot destinations
 */
function clipSlotDestinations(
  paths: Array<ClipPath | ReturnSlotPath>,
): ClipDestinations {
  const slots: AnySlotPosition[] = [];

  for (const path of paths) {
    if (path.kind === "return-slot") {
      slots.push({
        returnIndex: path.returnIndex,
        sceneIndex: path.sceneIndex,
      });

      continue;
    }

    // A bare track names two places at once, and guessing between them is how a
    // copy ends up on top of the source. A take lane names the arrangement
    // outright, so it needs a position there rather than a scene.
    if (path.kind !== "slot") {
      throw new Error(
        `toPath "${formatObjectPath(path)}" names a track but not a spot on it; add ` +
          `a position for its arrangement, as "${formatObjectPath(path)}[5|1]", or use ` +
          `"t${path.trackIndex}/s<scene>" for a clip slot`,
      );
    }

    slots.push({ trackIndex: path.trackIndex, sceneIndex: path.sceneIndex });
  }

  return {
    destination: "session",
    slots,
    arrangementTargets: [],
    arrangementPositions: [],
    arrangementRefusals: [],
  };
}
