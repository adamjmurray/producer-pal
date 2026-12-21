// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { livePath } from "#src/shared/live-api-path-builders.ts";

/**
 * Slack on how far the playhead may move between two readings and still count
 * as played: it moves in steps of about 60 ms, and a poll can run late.
 */
const SLACK_MS = 250;
const SLACK_RATIO = 1.25;

/** A fired slot, whose launch may wait for launch quantization. */
export interface FiredSlot {
  trackIndex: number;
  slotIndex: number;
}

/** A stop once this much has played. Numbers only, never a LiveAPI. */
export interface PlayedEnd {
  /** endAfter as sent */
  length: string;
  lengthBeats: number;
  /** Where the transport starts, when the call starts it */
  fromBeats: number | null;
  /** Fired slots the count waits for: none when the transport's start lands them */
  launches: FiredSlot[];
  /** The song meter the length was read in, for the result */
  numerator: number;
  denominator: number;
}

/** How much of a PlayedEnd has played. */
export interface PlayedCount {
  playedBeats: number;
  /** The last reading counted from, and when it was read */
  lastBeats: number | null;
  lastAt: number;
  /** Whether the launch has landed, so the count runs */
  counting: boolean;
  /** Per launch: whether its track has shown it fired */
  seen: boolean[];
}

/**
 * @param end - The stop
 * @param armedAt - When it was armed
 * @returns A count of nothing played yet, from where the transport starts
 */
export function startPlayedCount(end: PlayedEnd, armedAt: number): PlayedCount {
  return {
    playedBeats: 0,
    lastBeats: end.fromBeats,
    lastAt: armedAt,
    counting: end.launches.length === 0,
    seen: end.launches.map(() => false),
  };
}

/**
 * Count what has played since the last reading. Only once the fired slots
 * have launched: a fire over a playing transport waits for launch
 * quantization. A loop wrap counts what played on both sides of it; any other
 * jump of the playhead counts nothing.
 * @param liveSet - The live_set object
 * @param end - The stop
 * @param count - What has played so far, updated here
 * @param beats - The playhead now
 * @param settled - Whether a fire has had time to show on its track
 * @returns True once the whole length has played
 */
export function countPlayed(
  liveSet: LiveAPI,
  end: PlayedEnd,
  count: PlayedCount,
  beats: number,
  settled: boolean,
): boolean {
  const now = Date.now();

  if (!count.counting) {
    const landed = hasLaunched(end.launches, count.seen, settled);
    const seen = count.seen.includes(true);

    // A launch never seen fired went at the fire (no quantization), so it
    // counts from the first reading; one seen fired, from when it cleared.
    if (seen || count.lastBeats == null) {
      count.lastBeats = beats;
      count.lastAt = now;
    }

    if (!landed) {
      return false;
    }

    count.counting = true;
  }

  if (count.lastBeats != null) {
    count.playedBeats += playedBetween(
      liveSet,
      count.lastBeats,
      beats,
      now - count.lastAt,
    );
  }

  count.lastBeats = beats;
  count.lastAt = now;

  return count.playedBeats >= end.lengthBeats;
}

/**
 * The slots a scene fire launches: those holding a clip.
 * @param sceneIndex - The scene
 * @returns One per track with a clip in the scene
 */
export function sceneLaunches(sceneIndex: number): FiredSlot[] {
  const trackCount = LiveAPI.from(livePath.liveSet).getChildCount("tracks");
  const launches: FiredSlot[] = [];

  for (let trackIndex = 0; trackIndex < trackCount; trackIndex++) {
    const slot = LiveAPI.from(livePath.track(trackIndex).clipSlot(sceneIndex));

    if ((slot.getProperty("has_clip") as number) > 0) {
      launches.push({ trackIndex, slotIndex: sceneIndex });
    }
  }

  return launches;
}

// --- Helpers below main exports ---

/**
 * Whether every fired slot has launched. A fire shows on its track only a
 * moment after the request that made it, so a slot not (yet) showing as fired
 * counts as launched only once it has been seen fired, or once the fire has
 * had time to show: a launch with no quantization may never show.
 * @param launches - The fired slots
 * @param seen - Per slot, whether it has shown as fired; updated here
 * @param settled - Whether a fire has had time to show
 * @returns True once all have launched
 */
function hasLaunched(
  launches: FiredSlot[],
  seen: boolean[],
  settled: boolean,
): boolean {
  const firing = launches.map(isStillFired);

  for (const [index, fired] of firing.entries()) {
    seen[index] ||= fired;
  }

  return !firing.includes(true) && (settled || !seen.includes(false));
}

/**
 * @param launch - A fired slot
 * @returns True while its track still waits to launch it
 */
function isStillFired(launch: FiredSlot): boolean {
  const track = LiveAPI.from(livePath.track(launch.trackIndex));

  return track.getProperty("fired_slot_index") === launch.slotIndex;
}

/**
 * @param liveSet - The live_set object
 * @param last - The last reading
 * @param now - This reading
 * @param elapsedMs - Time between them
 * @returns The beats played between them, or 0 when the playhead jumped
 */
function playedBetween(
  liveSet: LiveAPI,
  last: number,
  now: number,
  elapsedMs: number,
): number {
  const beatsPerMs = (liveSet.getProperty("tempo") as number) / 60_000;
  const expected = elapsedMs * beatsPerMs;
  const slack = SLACK_MS * beatsPerMs;
  let played = now - last;

  // Only a step back or a late reading can be a wrap: the loop is read only
  // then, since it can change while playing.
  if (played < 0 || expected - played > slack) {
    played = withLoopWraps(liveSet, last, now, expected);
  }

  return played >= 0 && played <= expected * SLACK_RATIO + slack ? played : 0;
}

/**
 * @param liveSet - The live_set object
 * @param last - The last reading
 * @param now - This reading
 * @param expected - The beats the time between them plays
 * @returns The beats played between them, counting each loop wrap
 */
function withLoopWraps(
  liveSet: LiveAPI,
  last: number,
  now: number,
  expected: number,
): number {
  const step = now - last;

  if (!((liveSet.getProperty("loop") as number) > 0)) {
    return step;
  }

  const loopStart = liveSet.getProperty("loop_start") as number;
  const loopLength = liveSet.getProperty("loop_length") as number;
  const loopEnd = loopStart + loopLength;

  if (last > loopEnd || now < loopStart) {
    return step;
  }

  // Each wrap moves the playhead back a loop length, so add back as many as
  // the time between the readings played: a late reading can miss several.
  const wraps = Math.round((expected - step) / loopLength);

  return wraps >= 1 ? step + wraps * loopLength : step;
}
