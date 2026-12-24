// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

// Turning a `path` param into the ids it names, for every type a path can
// address. A path that names the wrong kind of thing reports the type it
// actually found, and its slot comes back empty — so what a miss costs is the
// caller's call: `delete` keeps the slot and reports the target skipped,
// `duplicate` refuses the whole call before it makes anything.

import { clipIdAtPath } from "#src/tools/clip/helpers/clip-path-lookup.ts";
import {
  endsOnPad,
  resolveNestedPadGroup,
} from "#src/tools/shared/device/helpers/pads/nested-pad.ts";
import { nestedDrumRackHint } from "#src/tools/shared/device/helpers/path/device-drumpad-navigation.ts";
import {
  findDrumPad,
  resolveDrumPadFromPath,
  resolvePathToLiveApi,
} from "#src/tools/shared/device/helpers/path/insertion-path.ts";
import {
  nothingAtPath,
  type ResolvedPath,
} from "#src/tools/shared/device/helpers/path/device-path-to-live-api.ts";
import {
  type IdLookup,
  nothingThere,
  type PathResolution,
  resolvePathEntry,
} from "#src/tools/shared/validation/helpers/id-per-path-lookup.ts";
import {
  sceneIdAtPath,
  trackIdAtPath,
} from "#src/tools/shared/validation/path-target-lookup.ts";

/** One path entry's lookup, for the types that live in the Set itself. */
type IdAtPath = (entry: string, label?: string) => IdLookup;

/** The types that live in the Set itself, rather than in a device chain. */
const SET_LOOKUPS: Record<string, IdAtPath> = {
  track: trackIdAtPath,
  scene: sceneIdAtPath,
  clip: clipIdAtPath,
};

/**
 * The same lookup for one path, for a caller that reports a miss instead of
 * warning: the resolution says what the entry named, or why it named nothing.
 * @param type - Object type ("track", "scene", "clip", "device", "drum-pad", or "chain")
 * @param entry - One path, as the caller wrote it
 * @param label - Param name the path came from, for the reason
 * @returns What that entry named
 */
export function resolvePathForType(
  type: string,
  entry: string,
  label = "path",
): PathResolution {
  return resolvePathEntry(entry, (path) => idAtPathForType(type)(path, label));
}

// --- Helpers below main exports ---

/**
 * One entry's lookup for a type, whether it lives in the Set or in a chain.
 * @param type - Object type ("track", "scene", "clip", "device", "drum-pad", or "chain")
 * @returns The lookup for one path entry of that type
 */
function idAtPathForType(type: string): IdAtPath {
  return (
    SET_LOOKUPS[type] ?? ((entry, label) => chainIdAtPath(entry, type, label))
  );
}

/**
 * Resolves the path of a type that lives in a device chain — a device, a drum
 * pad, or a chain.
 * @param entry - One path, as the caller wrote it
 * @param type - The target type ("device", "drum-pad", or "chain")
 * @param label - Param name the path came from, for the reason
 * @returns The object's id, or why there isn't one
 */
function chainIdAtPath(entry: string, type: string, label = "path"): IdLookup {
  const resolved = resolvePathToLiveApi(entry, label);

  // A type segment that named no device leaves an index nothing occupies, so
  // the place stands empty exactly like an out-of-range `d<n>` — but say what
  // the container does hold, which the bare miss below can't.
  if (resolved.namesNothing != null) {
    return nothingThere(nothingAtPath(entry, resolved.namesNothing, label));
  }

  return resolvePathToId(resolved, entry, label, type);
}

/**
 * Resolves a single path resolution result to an ID
 * @param resolved - Result from resolvePathToLiveApi
 * @param targetPath - Original path, for the reason
 * @param label - Param name the path came from, for the reason
 * @param type - The target type ("device", "drum-pad", or "chain")
 * @returns The resolved id, or why there isn't one
 */
function resolvePathToId(
  resolved: ResolvedPath,
  targetPath: string,
  label: string,
  type: string,
): IdLookup {
  if (type === "drum-pad") {
    return resolveDrumPadPathToId(resolved, targetPath, label);
  }

  if (type === "chain") {
    return resolveChainPathToId(resolved, targetPath, label);
  }

  return resolveDevicePathToId(resolved, targetPath, label);
}

/**
 * Resolves a path to the id of the whole drum pad it names. Only a bare pad
 * path qualifies: both operations a pad takes — clearing it, copying it — act
 * on the whole pad, so a path naming something inside one would reach further
 * than the caller asked.
 * @param resolved - Result from resolvePathToLiveApi
 * @param targetPath - Original path, for the reason
 * @param label - Param name the path came from, for the reason
 * @returns The pad's id, or why the path doesn't name one
 */
function resolveDrumPadPathToId(
  resolved: ResolvedPath,
  targetPath: string,
  label: string,
): IdLookup {
  if (resolved.targetType !== "drum-pad") {
    throw new Error(
      `${label} "${targetPath}" resolves to ${resolved.targetType}, not drum-pad`,
    );
  }

  // Resolution stops at the first pad, so a further pad segment is a pad of a
  // nested rack — padless, and worth saying so rather than claiming the path
  // names nothing.
  if (resolved.remainingSegments.length > 0) {
    throw new Error(
      resolved.remainingSegments.some((segment) => segment.startsWith("p"))
        ? `${label} "${targetPath}" names a pad of a nested Drum Rack, which has no pad objects — name a chain or a device inside it instead`
        : `${label} "${targetPath}" names something inside a drum pad, not the pad itself (expected something like "t0/d0/pC1")`,
    );
  }

  // resolveDrumPadFromPath returns the pad's *chain*, and the pad-level calls
  // are silent no-ops on a chain — so find the DrumPad object itself.
  const pad = findDrumPad(resolved.liveApiPath, resolved.drumPadNote as string);

  if (!pad) {
    return nothingThere(
      `drum-pad at ${label} "${targetPath}" does not exist${padMissHint(resolved)}`,
    );
  }

  return { id: pad.id };
}

/**
 * Resolves a path to the chain it names. A layer of a drum pad
 * ("t0/d0/pC1/c1"), a rack chain ("t0/d0/c1"), or a rack return chain.
 * @param resolved - Result from resolvePathToLiveApi
 * @param targetPath - Original path, for the reason
 * @param label - Param name the path came from, for the reason
 * @returns The chain's id, or why the path doesn't name one
 */
function resolveChainPathToId(
  resolved: ResolvedPath,
  targetPath: string,
  label: string,
): IdLookup {
  if (resolved.targetType === "drum-pad") {
    return resolveDrumChainPathToId(resolved, targetPath, label);
  }

  if (
    resolved.targetType !== "chain" &&
    resolved.targetType !== "return-chain"
  ) {
    throw new Error(
      `${label} "${targetPath}" resolves to ${resolved.targetType}, not chain`,
    );
  }

  const chain = LiveAPI.from(resolved.liveApiPath);

  if (!chain.exists()) {
    return nothingThere(`chain at ${label} "${targetPath}" does not exist`);
  }

  return { id: chain.id };
}

/**
 * Resolves a drum pad path to one of the pad's chains. A path ending on a pad
 * names its only layer; on a stacked pad that leaves a choice open, so it is
 * refused with the layers to choose from.
 * @param resolved - Result from resolvePathToLiveApi
 * @param targetPath - Original path, for the reason
 * @param label - Param name the path came from, for the reason
 * @returns The chain's id, or why the path doesn't name one
 */
function resolveDrumChainPathToId(
  resolved: ResolvedPath,
  targetPath: string,
  label: string,
): IdLookup {
  const note = resolved.drumPadNote as string;
  const segments = resolved.remainingSegments;
  const missing = (): IdLookup =>
    nothingThere(
      `chain at ${label} "${targetPath}" does not exist${padMissHint(resolved)}`,
    );

  if (endsOnPad(segments)) {
    const chains =
      resolveNestedPadGroup(resolved.liveApiPath, note, segments)?.chains ?? [];

    if (chains.length > 1) {
      const layers = chains.map((_, index) => `"${targetPath}/c${index}"`);

      throw new Error(
        `${label} "${targetPath}" names a drum pad holding ${chains.length} ` +
          `layers; name one: ${layers.join(", ")}`,
      );
    }

    return chains[0] == null ? missing() : { id: chains[0].id };
  }

  const result = resolveDrumPadFromPath(resolved.liveApiPath, note, segments);

  return !result.target || result.targetType !== "chain"
    ? missing()
    : { id: result.target.id };
}

/**
 * Resolves a path to the device it names, including a device inside a drum pad.
 * @param resolved - Result from resolvePathToLiveApi
 * @param targetPath - Original path, for the reason
 * @param label - Param name the path came from, for the reason
 * @returns The device's id, or why the path doesn't name one
 */
function resolveDevicePathToId(
  resolved: ResolvedPath,
  targetPath: string,
  label: string,
): IdLookup {
  // Direct device path (not through drum pad)
  if (resolved.targetType === "device") {
    const target = LiveAPI.from(resolved.liveApiPath);

    if (!target.exists()) {
      return nothingThere(`device at ${label} "${targetPath}" does not exist`);
    }

    return { id: target.id };
  }

  // Device nested inside a drum pad. Two forms resolve to the same device:
  // the explicit-chain `t0/d0/pC1/c0/d0` (remainingSegments ["c0","d0"]) and
  // the implicit-chain `t0/d0/pC1/d0` (["d0"], chain 0 implied) — matching the
  // forms read-device and update-device accept. `>= 1` covers both; a bare pad
  // (`pC1`, length 0) is the whole-pad case handled as a "drum-pad" target, and
  // an explicit chain with no device (`pC1/c0`, ["c0"]) resolves to a chain and
  // is rejected by the targetType check below.
  if (
    resolved.targetType === "drum-pad" &&
    resolved.remainingSegments.length > 0
  ) {
    const result = resolveDrumPadFromPath(
      resolved.liveApiPath,
      resolved.drumPadNote as string,
      resolved.remainingSegments,
    );

    if (!result.target || result.targetType !== "device") {
      return nothingThere(
        `device at ${label} "${targetPath}" does not exist${padMissHint(resolved)}`,
      );
    }

    return { id: result.target.id };
  }

  throw new Error(
    `${label} "${targetPath}" resolves to ${resolved.targetType}, not device`,
  );
}

/**
 * The nested-Drum-Rack "did you mean" for a path that resolved to a pad and
 * found nothing there.
 * @param resolved - The path's resolution, which stopped at a drum pad
 * @returns The hint, or "" when there is no nested kit to point at
 */
function padMissHint(resolved: ResolvedPath): string {
  return nestedDrumRackHint(
    resolved.liveApiPath,
    resolved.drumPadNote as string,
    resolved.remainingSegments,
  );
}
