// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { nestedRackHintForPath } from "#src/tools/shared/device/helpers/path/nested-rack-hint.ts";
import { idDoesNotExist } from "#src/tools/shared/validation/id-validation.ts";
import {
  type DrumPadGroup,
  chainsForInNote,
  drumPadPath,
  drumRackOfPad,
} from "#src/tools/shared/device/helpers/path/device-drumpad-navigation.ts";
import { nothingAtPath } from "#src/tools/shared/device/helpers/path/device-path-to-live-api.ts";
import {
  resolveDrumPadFromPath,
  resolvePathToLiveApi,
} from "#src/tools/shared/device/helpers/path/insertion-path.ts";
import {
  endsOnPad,
  resolveNestedPadGroup,
} from "#src/tools/shared/device/helpers/pads/nested-pad.ts";
import { objectIsGone } from "#src/tools/shared/write-pipeline/object-is-gone.ts";
import { type NamedTarget } from "#src/tools/shared/validation/lists/named-targets.ts";
import { type WrittenContainer } from "#src/tools/shared/validation/object-path-for-api.ts";

/** A bare pad path names the whole pad, so it resolves to a group of objects
 * rather than to one. Everything else resolves to a single object. */
export type ResolvedTarget =
  | { kind: "object"; target: LiveAPI }
  | { kind: "drum-pad"; group: DrumPadGroup; padPath: string };

/** A path that names nothing, as opposed to one that can't be resolved. */
export class NothingThereError extends Error {}

/** An object's own last path segment, so the rest of the path is its container. */
const OWN_SEGMENT = /\/[^/]+$/;

/**
 * Resolve a target by the param that named it.
 * @param item - The target, tagged with the param that named it
 * @param item.param - Which param named it
 * @param item.value - The id or path
 * @param item.sent - The param it was sent under, when it was an alias
 * @returns The resolved target
 * @throws Error when it names nothing a target can be
 */
export function resolveNamedTarget({
  param,
  value,
  sent = param,
}: NamedTarget): ResolvedTarget {
  const resolved =
    param === "id"
      ? resolveIdToTarget(value)
      : resolvePathToTarget(value, sent);

  if (!resolved) {
    throw param === "id"
      ? new Error(idDoesNotExist(value, undefined, sent))
      : new NothingThereError(
          `${nothingAtPath(value, undefined, sent)}${nestedRackHintForPath(value, sent)}`,
        );
  }

  return resolved;
}

/**
 * What names a resolved target: the same object has the same key whichever way
 * the call spelled it (an id, a path, a type segment like `inst`).
 * @param resolved - A resolved target
 * @returns The key
 */
export function resolvedTargetKey(resolved: ResolvedTarget): string {
  if (resolved.kind === "object") {
    return resolved.target.id;
  }

  const { pad, chains } = resolved.group;

  // A pad with no DrumPad object is known by the chains it routes to.
  return pad?.id ?? `pad-chains:${chains.map((chain) => chain.id).join(",")}`;
}

/**
 * Whether a target was destroyed since the call resolved it, as a rack does
 * the devices in it when an earlier target's preset replaces the rack. A pad
 * with no DrumPad object is gone once every chain it routes to is.
 * @param resolved - A resolved target
 * @returns True when it is gone
 */
export function targetIsGone(resolved: ResolvedTarget): boolean {
  if (resolved.kind === "object") {
    return objectIsGone(resolved.target);
  }

  const { pad, chains } = resolved.group;

  return pad != null
    ? objectIsGone(pad)
    : chains.length > 0 && chains.every(objectIsGone);
}

/**
 * The container spelling to echo for a target the call named by path.
 * @param writtenPath - The path the call named the target by
 * @returns The container spelling, or undefined for an id-addressed target
 */
export function writtenContainer(
  writtenPath: string | undefined,
): WrittenContainer | undefined {
  if (writtenPath == null) {
    return undefined;
  }

  const path = writtenPath.replace(OWN_SEGMENT, "");

  return { container: () => containerFromPath(path), path };
}

// --- Helpers below main exports ---

/**
 * Resolve an ID to a LiveAPI target
 * @param id - Object ID
 * @returns Resolved target or null if not found
 */
function resolveIdToTarget(id: string): ResolvedTarget | null {
  const target = LiveAPI.from(id);

  if (!target.exists()) {
    return null;
  }

  return drumPadTarget(target) ?? { kind: "object", target };
}

/**
 * A DrumPad id names the same thing its pad path does, so give it the same
 * whole-pad update. read-device hands these ids out, and without this most of
 * what it reports on a pad is "ignored: can't be set on a drum pad" when written back.
 * @param target - The object an id resolved to
 * @returns The whole-pad target, or null when this isn't a pad
 */
function drumPadTarget(target: LiveAPI): ResolvedTarget | null {
  if (target.type !== "DrumPad") {
    return null;
  }

  const rack = drumRackOfPad(target);
  const note = target.getProperty("note") as number;
  const chains = chainsForInNote(rack, note);

  return {
    kind: "drum-pad",
    group: { rackId: rack.id, note, pad: target, chains },
    padPath: drumPadPath(target),
  };
}

/**
 * Safely resolve a path to a Live API target, catching errors
 * @param path - Device/chain/drum-pad path
 * @returns Resolved target or null if not found or invalid
 */
function resolvePathToTargetSafe(path: string): ResolvedTarget | null {
  try {
    return resolvePathToTarget(path);
  } catch {
    // Only the container spelling to echo comes through here, and the target's
    // own entry already carries whatever went wrong with the path.
    return null;
  }
}

/**
 * Resolve a path to a Live API target (device, chain, or drum pad)
 * @param path - Device/chain/drum-pad path
 * @param label - The param the path was sent under
 * @returns Resolved target or null if not found
 */
function resolvePathToTarget(
  path: string,
  label = "path",
): ResolvedTarget | null {
  const resolved = resolvePathToLiveApi(path, label);

  // A type segment that named no device says what the container holds instead
  // of the bare miss the substituted position would report.
  if (resolved.namesNothing != null) {
    throw new NothingThereError(
      nothingAtPath(path, resolved.namesNothing, label),
    );
  }

  switch (resolved.targetType) {
    case "device": // fallthrough
    case "chain": // fallthrough

    case "return-chain": {
      const target = resolveTargetFromPath(resolved.liveApiPath);

      return target ? { kind: "object", target } : null;
    }

    case "drum-pad": {
      // drumPadNote is guaranteed for drum-pad targetType
      const drumPadNote = resolved.drumPadNote as string;
      const { remainingSegments } = resolved;

      // A path ending on a pad (pC1, pC1/c0/d0/pD1) names the whole pad;
      // anything further down (pC1/c0, pC1/d0) names one object inside it.
      if (endsOnPad(remainingSegments)) {
        const group = resolveNestedPadGroup(
          resolved.liveApiPath,
          drumPadNote,
          remainingSegments,
        );

        return group ? { kind: "drum-pad", group, padPath: path } : null;
      }

      const drumPadResult = resolveDrumPadFromPath(
        resolved.liveApiPath,
        drumPadNote,
        remainingSegments,
      );

      return drumPadResult.target
        ? { kind: "object", target: drumPadResult.target }
        : null;
    }

    // Unreachable: every TargetType is handled above, and the `never` keeps it
    // that way if a new one is added.
    /* v8 ignore start -- exhaustive switch: all TargetType values handled above */
    default: {
      const exhaustive: never = resolved.targetType;

      return exhaustive;
    }
    /* v8 ignore stop */
  }
}

/**
 * Resolve device or chain target from Live API path
 * @param liveApiPath - Live API canonical path
 * @returns LiveAPI object or null if not found
 */
function resolveTargetFromPath(liveApiPath: string): LiveAPI | null {
  const target = LiveAPI.from(liveApiPath);

  return target.exists() ? target : null;
}

/**
 * The object a container spelling names. Resolved from the spelling itself, not
 * off the target: pathField substitutes the spelling only once it checks out as
 * the target's parent, and a container read off the target proves nothing.
 * @param path - The container as the call spelled it
 * @returns The container, or null when the spelling names nothing
 */
function containerFromPath(path: string): LiveAPI | null {
  const resolved = resolvePathToTargetSafe(path);

  // A bare pad path names the whole pad, and a device written below one sits in
  // the pad's first chain.
  return resolved?.kind === "drum-pad"
    ? (resolved.group.chains[0] ?? null)
    : (resolved?.target ?? null);
}
