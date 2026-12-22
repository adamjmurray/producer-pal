// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { midiToNoteName } from "#src/shared/pitch.ts";
import { chainsForInNote } from "#src/tools/shared/device/helpers/path/device-drumpad-navigation.ts";
import { pathPrefix } from "#src/tools/shared/validation/object-path-for-api.ts";

/** The most layer paths one detail lists. */
const MAX_LISTED = 8;

/**
 * Live layers what lands on a drum pad with the chains already there. Say so,
 * and name the layers, so a caller who didn't mean to stack can take one off: all
 * of them on a pad with few, else only the ones this target brought.
 * Call it once every target has run: a later one can renumber the layers.
 * @param rack - The pad's Drum Rack
 * @param note - The pad's MIDI note
 * @param broughtIds - Ids of the chains this target brought
 * @param verb - What brought them
 * @returns The detail, or undefined when none of those chains is on the pad now
 */
export function layeredPadDetail(
  rack: LiveAPI,
  note: number,
  broughtIds: readonly string[],
  verb: "copy" | "move",
): string | undefined {
  const pad = padPathOnRack(rack, note);
  const layers = chainsForInNote(rack, note).map(({ id }, index) => ({
    path: `${pad}/c${index}`,
    index,
    brought: broughtIds.includes(id),
  }));
  const own = layers.filter(({ brought }) => brought);

  if (own.length === 0) {
    return undefined;
  }

  const total = `layered onto the pad, which now holds ${layers.length} layers`;

  if (layers.length > MAX_LISTED) {
    return `${total}; this ${verb}: ${ownLayers(own)}`;
  }

  const paths = layers.map(({ path, brought }) =>
    brought ? `${path} (this ${verb})` : path,
  );

  return `${total}: ${paths.join(", ")}`;
}

/**
 * A pad's path from its rack and note, for a pad that may have no DrumPad: a
 * Drum Rack nested in a drum pad has none.
 * @param rack - The pad's Drum Rack
 * @param note - The pad's MIDI note
 * @returns The path, e.g. "t0/d0/pC1"
 */
export function padPathOnRack(rack: LiveAPI, note: number): string {
  return `${pathPrefix(rack)}/p${midiToNoteName(note)}`;
}

// --- Helpers below main exports ---

/** One layer of a pad: its path, and its place among the pad's layers. */
interface Layer {
  path: string;
  index: number;
}

/**
 * Name the layers one target brought: each one, or the ends of a long run.
 * @param own - Those layers, in the pad's order; at least one
 * @returns The words for them
 */
function ownLayers(own: Layer[]): string {
  if (own.length <= MAX_LISTED) {
    return own.map(({ path }) => path).join(", ");
  }

  const first = own[0] as Layer;
  const last = own.at(-1) as Layer;
  // A move's chains can have other layers between them.
  const unbroken = last.index - first.index + 1 === own.length;

  return unbroken
    ? `${own.length} layers, ${first.path} to ${last.path}`
    : `${own.length} of the layers from ${first.path} to ${last.path}`;
}
