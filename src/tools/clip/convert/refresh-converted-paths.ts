// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// A conversion adds a track, which shifts the paths of every track after it, so
// a path an entry got earlier in the call can be stale by the end. Ids don't
// shift, so the paths are read again once the call is done.

import { type ClipResult } from "#src/tools/clip/helpers/clip-results.ts";
import { refreshPath } from "#src/tools/shared/validation/object-path-for-api.ts";

/**
 * Read the paths on the written entries again, and on what they converted.
 * @param entries - The entries the call wrote, and their pieces
 */
export function refreshPathsAfterConvert(entries: readonly ClipResult[]): void {
  for (const entry of entries) {
    refreshPath(entry, entry.id);

    if (entry.converted != null) {
      refreshPath(entry.converted.track, entry.converted.track.id);

      for (const part of [entry.converted.instrument, entry.converted.clip]) {
        if (part != null) {
          refreshPath(part, part.id);
        }
      }
    }
  }
}
