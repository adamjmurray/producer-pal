// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { vi } from "vitest";
import { beginLiveApiScope } from "#src/live-api-adapter/live-api-release.ts";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import { children } from "#src/test/mocks/mock-live-api-property-helpers.ts";
import {
  registerMockObject,
  type RegisteredMockObject,
} from "#src/test/mocks/mock-registry.ts";

export interface TransportOptions {
  tempo?: number;
  /** Where the playhead rests before the call, in beats */
  songTime?: number;
  playing?: boolean;
  /** The arrangement start position, in beats */
  startTime?: number;
  loop?: boolean;
  loopStart?: number;
  loopLength?: number;
  /** How long Live keeps answering with the old playhead and play state */
  startLagMs?: number;
  /** The same, after stop_playing */
  stopLagMs?: number;
  /** start_playing does nothing */
  neverStarts?: boolean;
  /** Where Live sends the start position when the transport stops */
  startTimeAfterStop?: number;
  /** How often Live moves the playhead it answers with; smooth by default */
  playheadStepMs?: number;
  /** Arrangement record is on */
  recording?: boolean;
  /** How many tracks the Set lists */
  trackCount?: number;
}

export interface Transport {
  liveSet: RegisteredMockObject;
  songTime: () => number;
  isPlaying: () => boolean;
  /** Start the transport, as start_playing does */
  start: () => void;
  /** The clock, as Date.now() answers */
  now: () => number;
  /** Stop the transport, as the user would */
  userStops: () => void;
  /** Move the playhead, as the user would */
  moveTo: (beats: number) => void;
  /** Make the next read of the playhead throw, once */
  breakPlayhead: () => void;
  /** Let time pass with no reading, as a busy V8 does */
  stall: (ms: number) => void;
  /** Change the song's time signature numerator, as a scene can */
  setNumerator: (value: number) => void;
  /** Runs on each wait tick, before the poll that follows it */
  onTick: (hook: () => void) => void;
}

/**
 * A Live Set whose transport runs on a clock that only a wait moves: each
 * `Task.schedule` moves `Date.now()` on, and the playhead with it while the
 * transport plays, wrapping at the loop end when the loop is on. So a hold
 * runs through at once, and a deadline is exact.
 *
 * Installs a global `Task`: call `vi.unstubAllGlobals()` after the test.
 * @param options - How the transport stands
 * @returns Handles on it
 */
export function setupTransport(options: TransportOptions = {}): Transport {
  const { tempo = 120, startLagMs = 0, stopLagMs = 0 } = options;
  const stepBeats = ((options.playheadStepMs ?? 0) / 60_000) * tempo;
  const realNow = Date.now();
  let skewMs = 0;
  let playing = options.playing === true;
  let { songTime = 0, startTime = 0 } = options;
  // What Live answers until a start or stop has settled
  let stale: { until: number; playing: boolean; songTime: number } | null =
    null;
  let broken = false;
  let numerator = 4;
  let tick: () => void = () => {};
  const loop = {
    on: options.loop === true,
    start: options.loopStart ?? 0,
    length: options.loopLength ?? 4,
  };

  vi.spyOn(Date, "now").mockImplementation(() => realNow + skewMs);

  const settled = (): boolean => stale == null || skewMs >= stale.until;

  const liveSet = registerMockObject("live_set", {
    path: livePath.liveSet,
    properties: {
      tempo,
      get signature_numerator() {
        return numerator;
      },
      signature_denominator: 4,
      record_mode: options.recording === true ? 1 : 0,
      tracks: children(
        ...Array.from(
          { length: options.trackCount ?? 0 },
          (_, index) => `track${index}`,
        ),
      ),
      get loop() {
        return loop.on ? 1 : 0;
      },
      get loop_start() {
        return loop.start;
      },
      get loop_length() {
        return loop.length;
      },
      get start_time() {
        return startTime;
      },
      get is_playing() {
        return (settled() ? playing : stale?.playing) ? 1 : 0;
      },
      get current_song_time() {
        if (broken) {
          broken = false;
          throw new Error("playhead unreadable");
        }

        return settled() ? inSteps(songTime, stepBeats) : stale?.songTime;
      },
    },
    methods: {
      start_playing: start,
      stop_playing: () => {
        stale = { until: skewMs + stopLagMs, playing, songTime };
        playing = false;
        startTime = options.startTimeAfterStop ?? startTime;
      },
    },
  });

  // The mock's set() doesn't feed back into get, so the start position and
  // loop do here: a play begins where the call put it.
  liveSet.set.mockImplementation((property: string, value: unknown) => {
    if (property === "start_time") {
      startTime = value as number;
    } else {
      writeLoop(loop, property, value);
    }
  });

  /**
   * Let time pass, and the playhead with it while playing.
   * @param ms - How long
   */
  function pass(ms: number): void {
    skewMs += ms;

    if (playing) {
      songTime = advance(songTime, (ms / 60_000) * tempo, loop);
    }
  }

  /** What start_playing does */
  function start(): void {
    if (options.neverStarts) {
      return;
    }

    stale = { until: skewMs + startLagMs, playing, songTime };
    playing = true;
    songTime = startTime;
  }

  stubTask((ms) => {
    pass(ms);
    tick();
  });

  return {
    liveSet,
    songTime: () => songTime,
    isPlaying: () => playing,
    start,
    now: () => realNow + skewMs,
    userStops: () => {
      playing = false;
    },
    moveTo: (beats) => {
      songTime = beats;
    },
    breakPlayhead: () => {
      broken = true;
    },
    stall: pass,
    setNumerator: (value) => {
      numerator = value;
    },
    onTick: (hook) => {
      tick = hook;
    },
  };
}

/**
 * @param beats - Where the playhead is
 * @param stepBeats - How far it moves at a time, or 0 when it moves smoothly
 * @returns Where it reads
 */
function inSteps(beats: number, stepBeats: number): number {
  return stepBeats > 0 ? Math.floor(beats / stepBeats) * stepBeats : beats;
}

/**
 * Install a global `Task` whose schedule runs at once, after `onSchedule`.
 * Also opens a request's scope, or the watch's own would release the objects of
 * the call that waits on it. The test setup closes it.
 * @param onSchedule - What a wait of `ms` does to the world first
 */
function stubTask(onSchedule: (ms: number) => void): void {
  beginLiveApiScope();
  vi.stubGlobal(
    "Task",
    class {
      constructor(private readonly callback: () => void) {}

      schedule(ms: number): void {
        onSchedule(ms);
        this.callback();
      }
    },
  );
}

/**
 * Feed a loop write back into the mock's loop.
 * @param loop - The arrangement loop
 * @param loop.on - Whether it is on
 * @param loop.start - Where it starts
 * @param loop.length - How long it is
 * @param property - The live_set property written
 * @param value - What was written
 */
function writeLoop(
  loop: { on: boolean; start: number; length: number },
  property: string,
  value: unknown,
): void {
  if (property === "loop") {
    loop.on = Boolean(value);
  } else if (property === "loop_start") {
    loop.start = value as number;
  } else if (property === "loop_length") {
    loop.length = value as number;
  }
}

/**
 * @param from - The playhead
 * @param beats - How far it plays
 * @param loop - The arrangement loop
 * @param loop.on - Whether it is on
 * @param loop.start - Where it starts
 * @param loop.length - How long it is
 * @returns Where the playhead is after, wrapped as Live wraps it: only one
 *   that was inside the loop
 */
function advance(
  from: number,
  beats: number,
  loop: { on: boolean; start: number; length: number },
): number {
  const loopEnd = loop.start + loop.length;
  let to = from + beats;

  if (loop.on && from < loopEnd) {
    while (to >= loopEnd) {
      to -= loop.length;
    }
  }

  return to;
}
