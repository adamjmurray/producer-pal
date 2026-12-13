// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { vi } from "vitest";
import { livePath } from "#src/shared/live-api-path-builders.ts";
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
  /** start_playing does nothing */
  neverStarts?: boolean;
  /** Where Live sends the start position when the transport stops */
  startTimeAfterStop?: number;
}

export interface Transport {
  liveSet: RegisteredMockObject;
  songTime: () => number;
  /** The clock, as Date.now() answers */
  now: () => number;
  /** Stop the transport, as the user would */
  userStops: () => void;
  /** Move the playhead, as the user would */
  moveTo: (beats: number) => void;
  /** Make the next read of the playhead throw, once */
  breakPlayhead: () => void;
  /** Runs on each wait tick, before the poll that follows it */
  onTick: (hook: () => void) => void;
}

/**
 * A Live Set whose transport runs on a clock that only a wait moves: each
 * `Task.schedule` moves `Date.now()` on, and the playhead with it while the
 * transport plays. So a hold runs through at once, and a deadline is exact.
 *
 * Installs a global `Task`: call `vi.unstubAllGlobals()` after the test.
 * @param options - How the transport stands
 * @returns Handles on it
 */
export function setupTransport(options: TransportOptions = {}): Transport {
  const { tempo = 120, startLagMs = 0 } = options;
  const realNow = Date.now();
  let skewMs = 0;
  let playing = options.playing === true;
  let songTime = options.songTime ?? 0;
  let startTime = options.startTime ?? 0;
  // What Live answers until a start has settled
  let stale: { until: number; playing: boolean; songTime: number } | null =
    null;
  let broken = false;
  let tick: () => void = () => {};

  vi.spyOn(Date, "now").mockImplementation(() => realNow + skewMs);

  const settled = (): boolean => stale == null || skewMs >= stale.until;

  const liveSet = registerMockObject("live_set", {
    path: livePath.liveSet,
    properties: {
      tempo,
      signature_numerator: 4,
      signature_denominator: 4,
      loop: options.loop ? 1 : 0,
      loop_start: options.loopStart ?? 0,
      loop_length: options.loopLength ?? 4,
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

        return settled() ? songTime : stale?.songTime;
      },
    },
    methods: {
      start_playing: () => {
        if (options.neverStarts) {
          return;
        }

        stale = { until: skewMs + startLagMs, playing, songTime };
        playing = true;
        songTime = startTime;
      },
      stop_playing: () => {
        playing = false;
        startTime = options.startTimeAfterStop ?? startTime;
      },
    },
  });

  // The mock's set() doesn't feed back into get, so the start position does
  // here: a play begins where the call put it.
  liveSet.set.mockImplementation((property: string, value: unknown) => {
    if (property === "start_time") {
      startTime = value as number;
    }
  });

  vi.stubGlobal(
    "Task",
    class {
      constructor(private readonly callback: () => void) {}

      schedule(ms: number): void {
        skewMs += ms;

        if (playing) {
          songTime += (ms / 60_000) * tempo;
        }

        tick();
        this.callback();
      }
    },
  );

  return {
    liveSet,
    songTime: () => songTime,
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
    onTick: (hook) => {
      tick = hook;
    },
  };
}
