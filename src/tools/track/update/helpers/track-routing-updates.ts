// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { refuseNamedTwice } from "#src/tools/shared/helpers/param-presence.ts";
import { isGroupTrack } from "#src/tools/shared/arrangement/tracks/tracks-inside-group.ts";
import {
  type TargetNotes,
  noteLanded,
  noteTarget,
  refuseTargetWork,
} from "#src/tools/shared/helpers/target-notes.ts";
import { type PairLabels } from "#src/tools/shared/validation/lists/list-pairing.ts";
import {
  type PairedParamLabels,
  pairParams,
} from "#src/tools/shared/validation/lists/paired-values.ts";

interface RoutingInfo {
  display_name: string;
  identifier: string | number;
}

export interface RoutingParams {
  inputRoutingType?: string;
  inputRoutingChannel?: string;
  outputRoutingType?: string;
  outputRoutingChannel?: string;
}

/** The routing params plus their deprecated aliases, as the caller sent them. */
export interface RoutingArgs extends RoutingParams {
  inputRoutingTypeId?: string;
  inputRoutingChannelId?: string;
  outputRoutingTypeId?: string;
  outputRoutingChannelId?: string;
}

/** The name each routing param was sent under: its own, or its deprecated alias. */
export type RoutingNames = Record<keyof RoutingParams, string>;

/** Routing params as the tool publishes them, for a call that sent no alias. */
const PUBLISHED_NAMES: RoutingNames = {
  inputRoutingType: "inputRoutingType",
  inputRoutingChannel: "inputRoutingChannel",
  outputRoutingType: "outputRoutingType",
  outputRoutingChannel: "outputRoutingChannel",
};

/**
 * A routing param's label in a mismatch warning.
 * @param param - The routing param
 * @returns Its label
 */
function routingLabel(param: keyof RoutingParams): PairLabels {
  return { param, noun: "routing", item: "track", shortfall: "kept theirs" };
}

const ROUTING_LABELS: PairedParamLabels<keyof RoutingParams> = {
  inputRoutingType: routingLabel("inputRoutingType"),
  inputRoutingChannel: routingLabel("inputRoutingChannel"),
  outputRoutingType: routingLabel("outputRoutingType"),
  outputRoutingChannel: routingLabel("outputRoutingChannel"),
};

/** The routing params that pair per target. */
export const ROUTING_PARAMS = Object.keys(ROUTING_LABELS) as Array<
  keyof RoutingParams
>;

/**
 * Split the routing params against the targets, one per track or one for all.
 * The deprecated aliases take one value for every track.
 * @param args - The routing params and aliases, as the caller sent them
 * @param count - How many targets the call named
 * @returns The routing for the target at an index
 */
export function routingValuesAt(
  args: RoutingArgs,
  count: number,
): (index: number) => RoutingParams {
  const at = pairParams(args, ROUTING_LABELS, count);

  return (index) => {
    const own = at(index);

    return {
      inputRoutingType: own.inputRoutingType ?? args.inputRoutingTypeId,
      inputRoutingChannel:
        own.inputRoutingChannel ?? args.inputRoutingChannelId,
      outputRoutingType: own.outputRoutingType ?? args.outputRoutingTypeId,
      outputRoutingChannel:
        own.outputRoutingChannel ?? args.outputRoutingChannelId,
    };
  };
}

/**
 * Refuse a routing param sent with the deprecated id spelling it replaced,
 * whatever the values: honoring either would drop the other without a word.
 * @param args - The routing params and aliases, as the caller sent them
 * @throws Error naming the pair that was sent
 */
export function refuseRoutingNamedTwice(args: RoutingArgs): void {
  for (const param of ROUTING_PARAMS) {
    const alias = `${param}Id` as const;

    refuseNamedTwice({
      param,
      value: args[param],
      noun: "routing",
      also: { [alias]: args[alias] },
      hint: `${alias} is deprecated`,
    });
  }
}

/**
 * The name each routing param was sent under. The alias only stands in for a
 * param the call left out.
 * @param args - The routing params and aliases, as the caller sent them
 * @returns The name to quote for each routing param in an error
 */
export function routingNamesSent(args: RoutingArgs): RoutingNames {
  return {
    inputRoutingType:
      args.inputRoutingType == null && args.inputRoutingTypeId != null
        ? "inputRoutingTypeId"
        : "inputRoutingType",
    inputRoutingChannel:
      args.inputRoutingChannel == null && args.inputRoutingChannelId != null
        ? "inputRoutingChannelId"
        : "inputRoutingChannel",
    outputRoutingType:
      args.outputRoutingType == null && args.outputRoutingTypeId != null
        ? "outputRoutingTypeId"
        : "outputRoutingType",
    outputRoutingChannel:
      args.outputRoutingChannel == null && args.outputRoutingChannelId != null
        ? "outputRoutingChannelId"
        : "outputRoutingChannel",
  };
}

/**
 * Apply routing properties to a track. Input routing exists only on regular,
 * non-group tracks, so it is refused on group/return/master tracks — mirroring
 * the read-side guard in track-routing.ts processCurrentRouting
 * (`!isGroup && category === "regular"`). Output routing applies to the tracks
 * that expose it (regular and return).
 * @param track - Track object
 * @param params - Routing properties
 * @param notes - What the track's entry has to say, added to
 * @param names - The names the params were sent under, for what is said
 */
export function applyRoutingProperties(
  track: LiveAPI,
  params: RoutingParams,
  notes: TargetNotes,
  names: RoutingNames = PUBLISHED_NAMES,
): void {
  const {
    inputRoutingType,
    inputRoutingChannel,
    outputRoutingType,
    outputRoutingChannel,
  } = params;

  if (inputRoutingType != null || inputRoutingChannel != null) {
    const category = (track.category as string | undefined) ?? "regular";
    const isGroup = isGroupTrack(track);

    if (isGroup || category !== "regular") {
      refuseTargetWork(
        notes,
        ["inputRoutingType", "inputRoutingChannel"],
        "input routing is only available on regular non-group tracks",
      );
    } else {
      setRouting(
        track,
        "input_routing_type",
        inputRoutingType,
        notes,
        names.inputRoutingType,
      );
      setRouting(
        track,
        "input_routing_channel",
        inputRoutingChannel,
        notes,
        names.inputRoutingChannel,
      );
    }
  }

  setRouting(
    track,
    "output_routing_type",
    outputRoutingType,
    notes,
    names.outputRoutingType,
  );
  setRouting(
    track,
    "output_routing_channel",
    outputRoutingChannel,
    notes,
    names.outputRoutingChannel,
  );
}

/** The published param a routing property is asked for with: what a refusal
 * counts as not done, whatever name the caller sent it under. */
const ROUTING_PARAM: Record<string, string> = {
  input_routing_type: "inputRoutingType",
  input_routing_channel: "inputRoutingChannel",
  output_routing_type: "outputRoutingType",
  output_routing_channel: "outputRoutingChannel",
};

/**
 * Set one routing property from a display name or a numeric identifier.
 * @param track - Track object
 * @param property - Live routing property, e.g. "input_routing_type"
 * @param value - Routing display name or identifier, or undefined to skip
 * @param notes - What the track's entry has to say, added to
 * @param param - The param the value was sent under
 */
function setRouting(
  track: LiveAPI,
  property: string,
  value: string | undefined,
  notes: TargetNotes,
  param: string,
): void {
  if (value == null) {
    return;
  }

  const identifier = resolveRoutingIdentifier(
    track,
    { property, param },
    value,
    notes,
  );

  if (identifier == null) {
    return;
  }

  track.setProperty(property, { identifier });
  noteLanded(notes, param);
}

/**
 * Resolve a routing display name (case-insensitive) against the track's
 * available list. One of the list's numeric identifiers works too, so callers
 * that already have one keep working.
 * @param track - Track object
 * @param routing - The Live routing property (e.g. "input_routing_type") and
 *   the param the value was sent under
 * @param routing.property - Live routing property
 * @param routing.param - The param the value was sent under
 * @param value - Routing display name or identifier
 * @param notes - What the track's entry has to say, added to
 * @returns The numeric identifier, or null when nothing matched
 */
function resolveRoutingIdentifier(
  track: LiveAPI,
  { property, param }: { property: string; param: string },
  value: string,
  notes: TargetNotes,
): number | null {
  const available = (track.getProperty(`available_${property}s`) ??
    []) as RoutingInfo[];
  const wanted = value.trim().toLowerCase();
  const matches = available.filter(
    (routing) => routing.display_name.toLowerCase() === wanted,
  );

  const [first] = matches;

  if (first != null) {
    // Two interfaces can share a display name. Take the first and say so, so
    // the model can send the identifier instead when it picked the wrong one.
    if (matches.length > 1) {
      const ids = matches.map((routing) => routing.identifier).join(", ");

      noteTarget(
        notes,
        `${matches.length} ${param} options are named "${value}"; used the first — send the identifier (${ids}) to pick another`,
      );
    }

    return Number(first.identifier);
  }

  // A number counts only when it is one of the options: Live may take an
  // unknown identifier without routing anything, and the entry would say it
  // landed.
  const asNumber = Number(wanted);
  const isAvailable = available.some(
    (routing) => Number(routing.identifier) === asNumber,
  );

  if (wanted !== "" && isAvailable) {
    return asNumber;
  }

  const names = available.map((routing) => routing.display_name).join(", ");

  refuseTargetWork(
    notes,
    [ROUTING_PARAM[property] as string],
    `the track has no ${param} named "${value}"; available: ${names || "none"}`,
  );

  return null;
}
