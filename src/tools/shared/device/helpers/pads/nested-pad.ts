// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

// Path resolution stops at a path's first pad and hands back the rest, so the
// rack holding a later pad ("t0/d0/pC1/c0/d0/pD1") is only findable by walking
// the live objects between them.

import {
  type DrumPadGroup,
  resolveDrumPadFromPath,
  resolveDrumPadGroup,
} from "#src/tools/shared/device/helpers/path/device-drumpad-navigation.ts";

/** A pad, by the rack that holds it. */
interface PadPlace {
  /** Live API path of the rack */
  rackPath: string;
  /** The pad's note name, or "*" for the catch-all */
  note: string;
}

/**
 * The last pad a path names. Segments below that pad are ignored.
 * @param liveApiPath - Live API path of the outermost rack
 * @param drumPadNote - Its pad the path opens with
 * @param segments - Segments after that pad
 * @returns The pad, or null when the path reaches no rack to hold it
 */
export function nestedPad(
  liveApiPath: string,
  drumPadNote: string,
  segments: string[],
): PadPlace | null {
  const padIndex = segments.findLastIndex((segment) => segment.startsWith("p"));

  if (padIndex < 0) {
    return { rackPath: liveApiPath, note: drumPadNote };
  }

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
 * Whether a path ends on a pad, so it names the whole pad and not one object
 * inside it.
 * @param segments - Segments after the path's first pad
 * @returns True for a bare pad path, nested or not
 */
export function endsOnPad(segments: string[]): boolean {
  return segments.at(-1)?.startsWith("p") ?? true;
}

/**
 * The whole pad a path ends on, with every chain on it.
 * @param liveApiPath - Live API path of the outermost rack
 * @param drumPadNote - Its pad the path opens with
 * @param segments - Segments after that pad, the last one a pad if there are any
 * @returns The pad and its chains, or null when the path names no pad
 */
export function resolveNestedPadGroup(
  liveApiPath: string,
  drumPadNote: string,
  segments: string[],
): DrumPadGroup | null {
  const pad = nestedPad(liveApiPath, drumPadNote, segments);

  return pad == null ? null : resolveDrumPadGroup(pad.rackPath, pad.note);
}
