// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

// Runs analyzer.js on a made-up clock, with the delays Live and Max have: song
// time reported late and in steps, audio that arrives a block at a time, and a
// main thread that can be busy. The audio side is the model of gen~ in
// analyzer-audio-model.ts. The rig in analyzer-rig-test-helpers.ts has no clock,
// so it can't show one of these outrunning another.

import vm from "node:vm";
import { AudioModel, type Song, type Stretch } from "./analyzer-audio-model.ts";
import { DEVICE_ID } from "./analyzer-live-api-test-helpers.ts";
import { code, constant } from "./analyzer-script-test-helpers.ts";

const STATS = constant("STATS");
/** Live moves the song time about this often. */
const STEP_MS = 60;

/** The song playing straight through, in ms on the clock and beats. */
export interface Play {
  startMs: number;
  endMs: number;
  fromBeats: number;
  /** Beats per minute, if not the song's */
  tempo?: number;
  /** Carries straight on from the last one: a loop's next pass, a jump, or a new
   * tempo */
  carriesOn?: boolean;
}

/** A bar the analyzer filed. */
export interface FiledBar {
  /** 0-based */
  bar: number;
  seconds: number;
  /** The mean square and the highest sample of what it heard */
  power: number;
  peak: number;
  heardAt: number;
  run: number;
  /** The mean square and the peak of each loudness slice */
  slices: Array<[number, number]>;
}

interface ClockSetup {
  numerator: number;
  denominator: number;
  tempo: number;
  rate: number;
  /** Audio block length */
  blockMs: number;
  /** How late Live reports a start, a stop and the song time */
  lagMs: number;
  /** How loud the song is at a position, in beats */
  level: (beats: number) => number;
  /** Samples of latency ahead of the device */
  latency?: number;
  /** Samples per vector: 64 by default, 32 with a 32-sample audio buffer */
  vector?: number;
  /** Whether to run the filters, which is slow */
  filters?: boolean;
}

export interface ClockedAnalyzer {
  /** Queues a play: Live's reports of it, late by lagMs. */
  play: (play: Play) => void;
  /** Changes the time signature at a time. */
  meter: (atMs: number, numerator: number, denominator: number) => void;
  /** Max's main thread does nothing in this span; what falls in it waits. */
  busy: (fromMs: number, toMs: number) => void;
  /** Switches the device on or off at a time. */
  deviceOn: (atMs: number, on: boolean) => void;
  /** Runs everything up to a time. */
  runTo: (ms: number) => void;
  /** The bars it holds. */
  filed: () => FiledBar[];
  /** Asks the analyzer something, now. */
  ask: (request: Record<string, unknown>) => Record<string, unknown> | null;
}

interface Job {
  atMs: number;
  order: number;
  /** Audio jobs run on time; the rest wait out a busy main thread */
  audio: boolean;
  name: string;
  run: () => void;
}

/** The made-up clock, and what is still to happen on it. */
class Clock {
  now = 0;
  busyFrom = Infinity;
  busyTo = -Infinity;
  #jobs: Job[] = [];
  #order = 0;

  at(atMs: number, run: () => void, audio = false, name = ""): Job {
    const job = { atMs, order: this.#order++, audio, name, run };

    this.#jobs.push(job);

    return job;
  }

  drop(job: Job | undefined): void {
    this.#jobs = this.#jobs.filter((other) => other !== job);
  }

  /** Takes back a report that is still to come. */
  dropReport(name: string, atMs: number): void {
    this.drop(this.#jobs.find((job) => job.name === name && job.atMs === atMs));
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

/** gen~ as the script sees it: whole blocks, the last one done by now. */
class Audio {
  readonly model: AudioModel;

  constructor(
    private clock: Clock,
    private setup: ClockSetup,
    song: Song,
  ) {
    this.model = new AudioModel({
      rate: setup.rate,
      // It can change while a test runs.
      get latency() {
        return setup.latency;
      },
      vector: setup.vector,
      filters: setup.filters,
      song,
    });
  }

  toSample(ms: number): number {
    return Math.round((ms * this.setup.rate) / 1000);
  }

  catchUp(): void {
    const { blockMs } = this.setup;

    this.model.runTo(
      this.toSample(Math.floor(this.clock.now / blockMs) * blockMs),
    );
  }
}

/**
 * Load analyzer.js on a made-up clock.
 * @param setup - The song and the delays
 * @returns What drives it
 */
export function clockedAnalyzer(setup: ClockSetup): ClockedAnalyzer {
  const clock = new Clock();
  const stretches: Stretch[] = [];
  const audio = new Audio(clock, setup, { stretches, level: setup.level });
  const observers = new Map<string, (args: unknown[]) => void>();
  const plays: Play[] = [];
  const replies: Array<Record<string, unknown>> = [];
  const state: Record<string, number> = {
    signature_numerator: setup.numerator,
    signature_denominator: setup.denominator,
  };
  const playAt = (ms: number): Play | undefined =>
    plays.findLast(({ startMs }) => startMs <= ms);
  const tempoOf = (play?: Play): number => play?.tempo ?? setup.tempo;
  const beatsAt = (ms: number, play: Play): number =>
    play.fromBeats +
    ((Math.min(ms, play.endMs) - play.startMs) * tempoOf(play)) / 60_000;

  const song = (name: string): number => {
    const play = playAt(clock.now);

    if (name === "is_playing") {
      return play != null && clock.now < play.endMs ? 1 : 0;
    }

    if (name === "latency_in_samples") {
      return setup.latency ?? 0;
    }

    if (name === "tempo") {
      return tempoOf(play);
    }

    if (name === "current_song_time") {
      return play == null ? 0 : beatsAt(clock.now, play);
    }

    return state[name] ?? 0;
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
      const last = plays.at(-1);

      plays.push(play);
      stretches.push({
        from: audio.toSample(play.startMs),
        to: audio.toSample(play.endMs),
        beats: play.fromBeats,
        samplesPerBeat: (60 * setup.rate) / tempoOf(play),
      });

      if (play.carriesOn === true && last != null) {
        clock.dropReport("is_playing", last.endMs + setup.lagMs);
      } else {
        report(play.startMs, "is_playing", 1);
      }

      for (let ms = play.startMs + STEP_MS; ms < play.endMs; ms += STEP_MS) {
        report(ms, "current_song_time", beatsAt(ms, play));
      }

      clock.at(
        play.endMs + setup.lagMs,
        () => observers.get("is_playing")?.(["is_playing", 0]),
        false,
        "is_playing",
      );
    },
    meter: (atMs, numerator, denominator) => {
      clock.at(atMs, () => {
        state.signature_numerator = numerator;
        state.signature_denominator = denominator;

        for (const name of ["signature_numerator", "signature_denominator"]) {
          observers.get(name)?.([name, state[name]]);
        }
      });
    },
    busy: (fromMs, toMs) => {
      clock.busyFrom = fromMs;
      clock.busyTo = toMs;
    },
    deviceOn: (atMs, on) => {
      clock.at(
        atMs,
        () => {
          audio.catchUp();
          audio.model.on = on;
        },
        true,
      );
      report(atMs, "is_active", on ? 1 : 0);
    },
    runTo: (ms) => clock.runTo(ms),
    filed: () => {
      const buckets = vm.runInContext("buckets", context) as Buckets;

      return [...buckets].map(([bar, sums]) => filedBar(bar, sums, setup.rate));
    },
    ask: (request) => {
      replies.length = 0;
      context.request("1", JSON.stringify(request));

      return replies[0] ?? null;
    },
  };
}

type Buckets = Map<number, Array<number | number[]>>;

// What the script keeps of a bar, by name.
function filedBar(
  bar: number,
  sums: Array<number | number[]>,
  rate: number,
): FiledBar {
  const at = (index: number): number => sums[index] as number;
  const peaks = sums[STATS + 6] as number[];

  return {
    bar,
    seconds: at(0) / rate,
    power: at(1) / at(0),
    peak: at(constant("PEAK")),
    heardAt: at(STATS + 1),
    run: at(STATS + 4),
    slices: (sums[STATS + 3] as number[]).map((power, i) => [
      power / 2,
      peaks[i] as number,
    ]),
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
          audio.catchUp();

          if (selector !== "stats") {
            audio.model.set(selector, Number(value));
          }
        },
        getvalueof: () => 1,
      }),
    },
    Buffer: class {
      peek(_channel: number, start: number, count: number): unknown {
        audio.catchUp();

        const values = audio.model.stats.slice(start, start + count);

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
      unquotedpath = "live_set tracks 0 devices 1";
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

      getcount(): number {
        return 0;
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
