// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { abletonBeatsToBarBeat } from "#src/notation/barbeat/time/barbeat-time.ts";
import { SAME_TIME_EPSILON } from "#src/shared/config.ts";
import { emitWarning } from "#src/shared/max/v8-max-console.ts";
import { waitUntil } from "#src/shared/max/v8-wait-until.ts";
import { findLocator } from "#src/tools/shared/locator/locators.ts";
import {
  type ParamHome,
  refuseParamsOutsideAction,
} from "#src/tools/shared/schema/refuse-params-outside-action.ts";
import {
  locateTarget,
  type LocatorTarget,
  type SongMeter,
} from "./locator-targets.ts";
import {
  type MaybePromise,
  type Step,
} from "#src/tools/shared/write-pipeline/write-pipeline-types.ts";
import { awaitAnalyzers } from "#src/tools/track/read/helpers/audio/analyzer-settling.ts";
import { cleanupTempClip, extendSongIfNeeded } from "./song-extension.ts";

/**
 * Stop playback if currently playing (required for locator modifications)
 * @param liveSet - The live_set LiveAPI object
 * @returns Nothing, as a promise only when an analyzer still has a bar to save
 */
export function stopPlaybackIfNeeded(liveSet: LiveAPI): MaybePromise<void> {
  if (!((liveSet.getProperty("is_playing") as number) > 0)) {
    return undefined;
  }

  liveSet.call("stop_playing");
  emitWarning("Playback stopped to modify locators");

  const waited = awaitAnalyzers();

  return waited instanceof Promise ? waited.then(() => {}) : undefined;
}

/**
 * Wait for the playhead to reach a time. Live moves it asynchronously after a
 * `current_song_time` write, and `set_or_delete_cue` acts wherever it is.
 *
 * The playhead can't pass the song's end: extend the song first
 * (`extendSongIfNeeded`) to reach a time beyond it.
 * @param liveSet - The live_set LiveAPI object
 * @param targetBeats - Expected position in beats
 * @returns True once it's there, false if it never got there
 */
export async function waitForPlayheadPosition(
  liveSet: LiveAPI,
  targetBeats: number,
): Promise<boolean> {
  return await waitUntil(
    () =>
      Math.abs(
        (liveSet.getProperty("current_song_time") as number) - targetBeats,
      ) < SAME_TIME_EPSILON,
    { pollingInterval: 10, maxRetries: 10 },
  );
}

/**
 * Toggle Live's cue at one time, which deletes the locator there — or creates
 * one where there is none. Stop playback first.
 * @param liveSet - The live_set LiveAPI object
 * @param beats - The time, in beats
 * @param meter - The song meter, to name the time in an error
 * @throws Error when the playhead doesn't get there: a toggle where it stalled
 *   would hit some other locator
 */
export async function toggleCueAt(
  liveSet: LiveAPI,
  beats: number,
  meter: SongMeter,
): Promise<void> {
  liveSet.set("current_song_time", beats);

  if (!(await waitForPlayheadPosition(liveSet, beats))) {
    const time = abletonBeatsToBarBeat(
      beats,
      meter.timeSigNumerator,
      meter.timeSigDenominator,
    );

    throw new Error(
      `Live didn't move the playhead to ${time}, so nothing changed there`,
    );
  }

  liveSet.call("set_or_delete_cue");
}

/**
 * Create a locator at the target's time.
 * @param liveSet - The live_set LiveAPI object
 * @param target - The time to create at, and the name to give it
 * @param meter - The song meter a bar|beat is read in
 * @param context - Context object with silenceWavPath
 * @param landed - Says the locator exists, so a failure naming it still reports it
 * @returns Created locator info
 * @throws Error when no locator could be made, or it exists with another name
 */
export async function createLocator(
  liveSet: LiveAPI,
  target: LocatorTarget,
  meter: SongMeter,
  context: { silenceWavPath?: string },
  landed: Step<unknown>["landed"],
): Promise<Record<string, unknown>> {
  const { beats, found: existing } = locateTarget(liveSet, target, meter);
  const targetBeats = beats as number;

  if (existing) {
    return createWhereOneIs(target, existing.locator);
  }

  await stopPlaybackIfNeeded(liveSet);

  // The playhead can't pass the song's end, so extend it for a later locator.
  const tempClipInfo = extendSongIfNeeded(liveSet, targetBeats, context);

  try {
    await toggleCueAt(liveSet, targetBeats, meter);
  } catch (error) {
    cleanupTempClip(tempClipInfo);

    throw error;
  }

  // The locator exists now: a cleanup failure goes on its entry, not in place of it.
  const leftovers: string[] = [];

  cleanupTempClip(tempClipInfo, (message) => leftovers.push(message));

  try {
    const created = nameCreatedLocator(liveSet, target, targetBeats, landed);

    return leftovers.length > 0
      ? { ...created, detail: leftovers.join("; ") }
      : created;
  } catch (error) {
    for (const message of leftovers) {
      emitWarning(message);
    }

    throw error;
  }
}

/**
 * Rename the locator an id or time target names.
 * @param liveSet - The live_set LiveAPI object
 * @param target - The locator, and its new name
 * @param meter - The song meter a bar|beat is read in
 * @returns Rename result
 * @throws Error when no locator is there to rename
 */
export function renameLocator(
  liveSet: LiveAPI,
  target: LocatorTarget,
  meter: SongMeter,
): Record<string, unknown> {
  const { found } = locateTarget(liveSet, target, meter);

  if (found == null) {
    throw new Error(
      target.param === "locatorId"
        ? `no locator with id "${target.value}"`
        : `no locator at ${target.value}`,
    );
  }

  found.locator.set("name", target.name);

  return { operation: "rename", id: found.locator.id };
}

const LOCATOR_OPERATIONS = ["create", "delete", "rename"];

// Create makes a locator, so it has no id to name.
const LOCATOR_PARAM_HOMES: Record<string, ParamHome> = {
  locatorId: { locatorOperation: ["delete", "rename"] },
  locatorTime: { locatorOperation: LOCATOR_OPERATIONS },
  locatorName: { locatorOperation: LOCATOR_OPERATIONS },
};

/**
 * Refuse a call that sends locator args its locatorOperation doesn't read, or
 * that names no locatorOperation to act on.
 *
 * Without an operation there is nothing to create, delete or rename, so the
 * args name no work at all and the call returns a bare id that reads as
 * success. They apply to the whole call, so there is no per-target result to
 * carry a skip. Nothing has been written yet when this runs.
 * @param locatorOperation - The operation, if given
 * @param args - The locator args that only mean something with an operation
 */
export function validateLocatorOperation(
  locatorOperation: string | undefined,
  args: { locatorId?: string; locatorTime?: string; locatorName?: string },
): void {
  refuseParamsOutsideAction({ locatorOperation }, args, LOCATOR_PARAM_HOMES);
}

// --- Helpers below main exports ---

/**
 * Find the locator a toggle made, and give it its name.
 * @param liveSet - The live_set LiveAPI object
 * @param target - The time, and the name to give
 * @param targetBeats - The time, in beats
 * @param landed - Says the locator exists
 * @returns The create entry
 * @throws Error when Live made no locator, or refused the name
 */
function nameCreatedLocator(
  liveSet: LiveAPI,
  target: LocatorTarget,
  targetBeats: number,
  landed: Step<unknown>["landed"],
): Record<string, unknown> {
  const found = findLocator(liveSet, { timeInBeats: targetBeats });

  if (found == null) {
    throw new Error(`Live made no locator at ${target.value}`);
  }

  landed("created", { operation: "create", id: found.locator.id });

  if (target.name != null) {
    found.locator.set("name", target.name);
  }

  return { operation: "create", id: found.locator.id };
}

/**
 * The entry for a create where a locator already is. Nothing is written: a
 * toggle there would delete it, and renaming it is rename's job.
 * @param target - The time, and the name the caller asked for
 * @param existing - The locator already there
 * @returns A no-op entry
 * @throws Error when the name asked for didn't land
 */
function createWhereOneIs(
  target: LocatorTarget,
  existing: LiveAPI,
): Record<string, unknown> {
  const already = `a locator is already at ${target.value}`;

  if (target.name == null || target.name === existing.getName()) {
    return { operation: "create", id: existing.id, detail: already };
  }

  throw new Error(`not created: ${already}; rename it instead`);
}
