// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { waitUntil } from "#src/shared/max/v8-wait-until.ts";

/** How often to look. */
const POLL_MS = 50;

/**
 * How long the channels must read the same. Live refreshes a track's channels
 * up to a tick (about 100 ms) after its routing type changes, and until then
 * the old type's channel can pass for the new one's ("Ch. 3" is in both).
 */
const STABLE_MS = 200;

/** Looks in a row that span {@link STABLE_MS}. */
const STABLE_LOOKS = STABLE_MS / POLL_MS + 1;

/** The longest to look, for a track whose channels keep changing. */
const MAX_WAIT_MS = 600;

/** A routing something should be on. */
export interface WantedRouting {
  /** The track or device that has it */
  on: LiveAPI;
  /** The Live routing property, type or channel */
  property: string;
  /** The type's or channel's name */
  name: string;
}

/**
 * The routings that aren't on what they should be, once Live has settled which
 * channels their routing types have. Only reads, never throws: a write this
 * long after a conversion would be an undo step of its own.
 * @param wanted - The routings to look at
 * @returns The ones on something else, in the order given
 */
export async function lostRoutings(
  wanted: WantedRouting[],
): Promise<WantedRouting[]> {
  if (wanted.length === 0) {
    return [];
  }

  let current: Array<string | undefined> = [];
  let looks = 0;

  await waitUntil(
    () => {
      const now = wanted.map(currentName);
      const same = now.every((name, index) => name === current[index]);

      looks = same ? looks + 1 : 1;
      current = now;

      return looks >= STABLE_LOOKS;
    },
    { pollingInterval: POLL_MS, maxRetries: MAX_WAIT_MS / POLL_MS },
  );

  return wanted.filter(
    (routing) => normalized(currentName(routing)) !== normalized(routing.name),
  );
}

// --- Helpers below main export ---

/**
 * The name of the type or channel a routing is on.
 * @param routing - The routing
 * @returns Its name, or undefined when it can't be read
 */
function currentName(routing: WantedRouting): string | undefined {
  try {
    const option = routing.on.getProperty(routing.property) as {
      display_name: string;
    } | null;

    return option?.display_name;
  } catch {
    // The conversion already landed, so this can only be reported.
    return undefined;
  }
}

/**
 * A routing name as routing params match it: whatever its case.
 * @param name - The name
 * @returns The name to compare
 */
function normalized(name: string | undefined): string | undefined {
  return name?.trim().toLowerCase();
}
