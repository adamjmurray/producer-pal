// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

// Runs listener.js on a made-up clock, with the delays Live and Max have: song
// time reported late and in steps, a snap taken on the next audio block, and a
// main thread that can be busy. The rig in listener-rig-test-helpers.ts has no
// clock, so it can't show one of these outrunning another.

import vm from "node:vm";
import { DEVICE_ID, code, constant } from "./listener-rig-test-helpers.ts";

const RATE = 48_000;
const STATS = constant("STATS");
const SNAP = constant("SNAP");
const LATE_MS = constant("MEASURE_LATE_MS");
/** Live moves the song time about this often. */
const STEP_MS = 60;

/** One play, in ms on the made-up clock and beats in the song. */
export interface Play {
  startMs: number;
  endMs: number;
  fromBeats: number;
}

/** A bar the listener filed, and when the audio in it was heard. */
export interface FiledBar {
  /** 0-based */
  bar: number;
  fromMs: number;
  toMs: number;
}

interface ClockSetup {
  numerator: number;
  denominator: number;
  tempo: number;
  /** Audio block length */
  blockMs: number;
  /** How late Live reports a start, a stop and the song time */
  lagMs: number;
}

export interface ClockedListener {
  /** Queues a play: Live's reports of it, late by lagMs. */
  play: (play: Play) => void;
  /** Max's main thread does nothing in this span; what falls in it waits. */
  busy: (fromMs: number, toMs: number) => void;
  /** Switches the device on or off at a time. */
  deviceOn: (atMs: number, on: boolean) => void;
  /** Runs everything up to a time. */
  runTo: (ms: number) => void;
  /** The bars it holds. */
  filed: () => FiledBar[];
  /** Asks the listener something, now. */
  ask: (request: Record<string, unknown>) => Record<string, unknown> | null;
}

interface Job {
  atMs: number;
  order: number;
  /** Audio jobs run on time; the rest wait out a busy main thread */
  audio: boolean;
  run: () => void;
}

/** The made-up clock, and what is still to happen on it. */
class Clock {
  now = 0;
  busyFrom = Infinity;
  busyTo = -Infinity;
  #jobs: Job[] = [];
  #order = 0;

  at(atMs: number, run: () => void, audio = false): Job {
    const job = { atMs, order: this.#order++, audio, run };

    this.#jobs.push(job);

    return job;
  }

  drop(job: Job | undefined): void {
    this.#jobs = this.#jobs.filter((other) => other !== job);
  }

  runTo(ms: number): void {
    for (;;) {
      const next = this.#jobs.toSorted(
        (a, b) => this.#due(a) - this.#due(b) || a.order - b.order,
      )[0];

      if (next == null || this.#due(next) > ms) {
        break;
      }

      this.drop(next);
      this.now = Math.max(this.now, this.#due(next));
      next.run();
    }

    this.now = ms;
  }

  #due({ atMs, audio }: Job): number {
    return !audio && atMs >= this.busyFrom && atMs < this.busyTo
      ? this.busyTo
      : atMs;
  }
}

/** gen~ as the script sees it: sums that name the span of audio they cover. */
class Audio {
  stats: number[] = [];
  on = true;
  #sentSnap = 0;
  #sinceMs = 0;

  constructor(
    private clock: Clock,
    private blockMs: number,
  ) {}

  snap(value: number): void {
    this.#sentSnap = value;

    const block =
      (Math.floor(this.clock.now / this.blockMs) + 1) * this.blockMs;

    this.clock.at(block, () => this.take(), true);
  }

  take(): void {
    if (!this.on || (this.stats[SNAP] ?? 0) === this.#sentSnap) {
      return;
    }

    const sums = Array.from({ length: STATS }, () => 0);

    sums[0] = ((this.clock.now - this.#sinceMs) / 1000) * RATE;
    sums[1] = this.#sinceMs - LATE_MS;
    sums[2] = this.clock.now - LATE_MS;
    sums[constant("SAMPLE_RATE")] = RATE;
    sums[SNAP] = this.#sentSnap;
    this.stats = sums;
    this.#sinceMs = this.clock.now;
  }
}

/**
 * Load listener.js on a made-up clock.
 * @param setup - The song and the delays
 * @returns What drives it
 */
export function clockedListener(setup: ClockSetup): ClockedListener {
  const clock = new Clock();
  const audio = new Audio(clock, setup.blockMs);
  const observers = new Map<string, (args: unknown[]) => void>();
  const plays: Play[] = [];
  const replies: Array<Record<string, unknown>> = [];
  const beatsAt = (ms: number, { startMs, endMs, fromBeats }: Play): number =>
    fromBeats + ((Math.min(ms, endMs) - startMs) * setup.tempo) / 60_000;

  const song = (name: string): number => {
    if (name === "current_song_time") {
      const play = plays.findLast(({ startMs }) => startMs <= clock.now);

      return play == null ? 0 : beatsAt(clock.now, play);
    }

    return (
      {
        signature_numerator: setup.numerator,
        signature_denominator: setup.denominator,
        tempo: setup.tempo,
      }[name] ?? 0
    );
  };

  const context = vm.createContext(
    sandbox(clock, audio, observers, song, replies),
  ) as unknown as {
    bang: () => void;
    request: (id: string, json: string) => void;
  };

  vm.runInContext(code, context);
  context.bang();

  const report = (atMs: number, name: string, value: number): void => {
    clock.at(atMs + setup.lagMs, () => observers.get(name)?.([name, value]));
  };

  return {
    play: (play) => {
      plays.push(play);
      report(play.startMs, "is_playing", 1);

      for (let ms = play.startMs + STEP_MS; ms < play.endMs; ms += STEP_MS) {
        report(ms, "current_song_time", beatsAt(ms, play));
      }

      report(play.endMs, "is_playing", 0);
    },
    busy: (fromMs, toMs) => {
      clock.busyFrom = fromMs;
      clock.busyTo = toMs;
    },
    deviceOn: (atMs, on) => {
      clock.at(
        atMs,
        () => {
          audio.on = on;
          audio.take();
        },
        true,
      );
    },
    runTo: (ms) => clock.runTo(ms),
    filed: () =>
      [...(vm.runInContext("buckets", context) as Map<number, number[]>)].map(
        ([bar, sums]) => ({
          bar,
          fromMs: sums[1] as number,
          toMs: sums[2] as number,
        }),
      ),
    ask: (request) => {
      replies.length = 0;
      context.request("1", JSON.stringify(request));

      return replies[0] ?? null;
    },
  };
}

// The globals Max gives a script.
function sandbox(
  clock: Clock,
  audio: Audio,
  observers: Map<string, (args: unknown[]) => void>,
  song: (name: string) => number,
  replies: Array<Record<string, unknown>>,
): object {
  return {
    patcher: {
      newdefault: () => ({}),
      getnamed: () => ({
        message: (selector: string, value: unknown) => {
          if (selector === "snap") {
            audio.snap(Number(value));
          }
        },
        getvalueof: () => 1,
      }),
    },
    Buffer: class {
      peek(_channel: number, start: number, count: number): unknown {
        const values = Array.from(
          { length: count },
          (_, i) => audio.stats[start + i] ?? 0,
        );

        return count === 1 ? values[0] : values;
      }
    },
    Task: class {
      #job: Job | undefined;

      constructor(private fn: () => void) {}

      schedule(delay = 0): void {
        this.#job = clock.at(clock.now + delay, () => this.fn());
      }

      cancel(): void {
        clock.drop(this.#job);
      }
    },
    Global: class {},
    LiveAPI: class {
      id = DEVICE_ID;
      path = "";
      unquotedpath = "live_set tracks 0";
      #watch: ((args: unknown[]) => void) | undefined;

      constructor(first?: unknown) {
        this.#watch =
          typeof first === "function"
            ? (first as (args: unknown[]) => void)
            : undefined;
      }

      set property(name: string) {
        if (this.#watch != null) {
          observers.set(name, this.#watch);
        }
      }

      get(name: string): unknown[] {
        return name === "devices" ? [] : [song(name)];
      }

      goto(): void {}

      call(): void {}
    },
    messnamed: (_bus: string, _op: string, _id: string, json: string) => {
      replies.push(JSON.parse(json) as Record<string, unknown>);
    },
    post: () => {},
    Date: { now: () => clock.now },
  };
}
