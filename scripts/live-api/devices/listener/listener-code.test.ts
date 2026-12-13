// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { readFileSync } from "node:fs";
import { join } from "node:path";
import vm from "node:vm";
import { describe, expect, it } from "vitest";

const code = readFileSync(
  join(
    import.meta.dirname,
    "../../../../max-for-live-device/listener/listener.js",
  ),
  "utf8",
);

const DEVICE_ID = "42";
const STATS = 24;

interface Rig {
  /** Sends a request over the bus; returns the reply, or null for none. */
  ask: (request: Record<string, unknown>, raw?: string) => unknown;
  /** What gen~ would copy into the stats buffer at the next snap. */
  setSums: (sums: number[]) => void;
  playing: (on: boolean) => void;
  /** Moves the playhead to a song time in beats. */
  at: (beats: number) => void;
  /** Sets the clock Date.now() reads, in ms. */
  clock: (ms: number) => void;
  /** The track's playing Session clip slot changes; -1 for none. */
  slot: (index: number) => void;
  /** Moves the device to another track, playing the given slot. */
  move: (trackPath: string, playingSlot: number) => void;
}

// Runs listener.js against stand-ins for Max's patcher, buffer~, Task and
// LiveAPI. A Task runs as soon as it is scheduled. As in Max, watching a
// property reports its value at once.
function loadListener(
  song: Record<string, number> = {},
  firstTrack = "live_set tracks 0",
): Rig {
  let trackPath = firstTrack;
  let playingSlot = -1;
  let sums = Array.from({ length: STATS }, () => 0);
  let now = 1000;
  const replies: unknown[] = [];
  const observers = new Map<string, (args: unknown[]) => void>();
  const state: Record<string, number> = {
    signature_numerator: 4,
    signature_denominator: 4,
    tempo: 120,
    current_song_time: 0,
    ...song,
  };

  class LiveAPI {
    id: string;
    unquotedpath: string;
    #watch: ((args: unknown[]) => void) | null;

    constructor(...args: unknown[]) {
      const path = String(args.at(-1));

      this.#watch = typeof args[0] === "function" ? (args[0] as never) : null;
      this.id = path === "this_device" ? DEVICE_ID : "1";
      this.unquotedpath =
        path === "this_device canonical_parent" ? trackPath : path;
    }

    set property(name: string) {
      if (this.#watch != null) {
        observers.set(name, this.#watch);
        this.#watch([name, this.get(name)[0]]);
      }
    }

    get(name: string): number[] {
      return [name === "playing_slot_index" ? playingSlot : (state[name] ?? 0)];
    }
  }

  const sandbox = {
    patcher: {
      newdefault: () => ({}),
      getnamed: () => ({ message: () => {} }),
    },
    Buffer: class {
      peek(_channel: number, start: number, count: number): number[] {
        return sums.slice(start, start + count);
      }
    },
    Task: class {
      #fn: () => void;

      constructor(fn: () => void) {
        this.#fn = fn;
      }

      schedule(): void {
        this.#fn();
      }
    },
    LiveAPI,
    messnamed: (_channel: string, _op: string, _id: string, json: string) => {
      replies.push(JSON.parse(json));
    },
    post: () => {},
    Date: { now: () => now },
  };
  const context = vm.createContext(sandbox) as unknown as {
    bang: () => void;
    request: (id: string, json: string) => void;
  };

  vm.runInContext(code, context);
  context.bang();

  return {
    ask: (request, raw) => {
      replies.length = 0;
      context.request("1", raw ?? JSON.stringify(request));

      return replies[0] ?? null;
    },
    setSums: (next) => {
      sums = next;
    },
    playing: (on) => observers.get("is_playing")?.(["is_playing", on ? 1 : 0]),
    at: (beats) => {
      state.current_song_time = beats;
      observers.get("current_song_time")?.(["current_song_time", beats]);
    },
    clock: (ms) => {
      now = ms;
    },
    slot: (index) => {
      playingSlot = index;
      observers.get("playing_slot_index")?.(["playing_slot_index", index]);
    },
    move: (path, slot) => {
      trackPath = path;
      playingSlot = slot;
    },
  };
}

/**
 * One second of stereo at 48 kHz: both channels at the same level, no side.
 * @param power - Mean square of each channel
 * @param peak - The biggest sample
 * @returns The stats buffer
 */
function oneSecond(power: number, peak: number): number[] {
  const n = 48000;
  const sums = Array.from({ length: STATS }, () => 0);

  sums[0] = n;
  sums.splice(1, 3, power * n, power * n, power * n);
  sums[4] = peak;
  sums.splice(5, 3, power * n, power * n, power * n);
  sums.splice(8, 7, ...Array.from({ length: 7 }, () => (power * n) / 7));
  sums.splice(15, 6, power * n, 0, power * n, 0, power * n, (power * n) / 100);
  sums[22] = 48000;

  // K-weighting leaves a 1 kHz tone as it is: both channels' power.
  return withSlices(
    sums,
    Array.from({ length: 10 }, () => 2 * power),
  );
}

/**
 * @param sums - A stats buffer
 * @param slices - K-weighted mean power of each 100 ms slice
 * @returns The buffer with those slices after the stats
 */
function withSlices(sums: number[], slices: number[]): number[] {
  return [...sums.slice(0, STATS).with(23, slices.length), ...slices];
}

const read = (
  rig: Rig,
  args: Record<string, unknown> = {},
): Record<string, unknown> =>
  rig.ask({ deviceId: DEVICE_ID, op: "listener_read", ...args }) as Record<
    string,
    unknown
  >;

describe("listener.js", () => {
  it("reads a band whose L and R cancel far above any real side/mid", () => {
    const rig = loadListener();
    const sums = oneSecond(0.01, 0.5);

    // Low band: no mid, all side.
    sums.splice(15, 2, 0, 0.01 * 48000);
    rig.playing(true);
    rig.setSums(sums);
    rig.at(4);

    const width = read(rig).width as Record<string, number | null>;

    expect(width.lo).toBeGreaterThan(100);
  });

  it("calls a band with nothing in it silent, not mono", () => {
    const rig = loadListener();
    const sums = oneSecond(0.01, 0.5);

    // High band: no mid, no side, and a filter tail far below hearing.
    sums.splice(19, 2, 1e-12 * 48000, 0);
    rig.playing(true);
    rig.setSums(sums);
    rig.at(4);

    expect(read(rig).width).toStrictEqual({
      lo: null,
      mid: null,
      hi: "silent",
    });
  });

  it("answers only its own device, only for listener_read", () => {
    const rig = loadListener();

    expect(rig.ask({ deviceId: "7", op: "listener_read" })).toBeNull();
    expect(rig.ask({ deviceId: DEVICE_ID, op: "info" })).toBeNull();
    expect(rig.ask({}, "not json")).toBeNull();
    expect(read(rig)).toStrictEqual({
      success: true,
      listener: true,
      range: [1, 1],
      measuredBars: "",
      allBars: "",
      slots: [],
    });
  });

  it("files a bar's sums when the playhead leaves it, and reads them back", () => {
    const rig = loadListener();

    rig.playing(true);
    rig.setSums(oneSecond(0.01, 0.5));
    rig.at(4);

    expect(read(rig)).toStrictEqual({
      success: true,
      listener: true,
      range: [1, 1],
      measuredBars: "1",
      allBars: "1",
      slots: [],
      seconds: 1,
      // A 4/4 bar at 120 BPM lasts 2 s; it heard half.
      fullSeconds: 2,
      firstHeardAt: 1000,
      lastHeardAt: 1000,
      peak: -6,
      lufs: -17.7,
      crest: 14,
      corr: 1,
      lowCorr: 1,
      width: { lo: null, mid: null, hi: -20 },
      absBands: {
        sub: -28.5,
        bass: -28.5,
        lmid: -28.5,
        mid: -28.5,
        pres: -28.5,
        bril: -28.5,
        air: -28.5,
      },
      bands: {
        sub: -8.5,
        bass: -8.5,
        lmid: -8.5,
        mid: -8.5,
        pres: -8.5,
        bril: -8.5,
        air: -8.5,
      },
      tilt: expect.any(Number),
      clipped: 0,
    });
  });

  it("discards what played before the transport started", () => {
    const rig = loadListener();

    rig.setSums(oneSecond(0.01, 0.5));
    rig.playing(true);

    expect(read(rig).allBars).toBe("");
  });

  it("drops a bar it heard less than a quarter of", () => {
    const rig = loadListener();

    rig.playing(true);
    rig.setSums(oneSecond(0.01, 0.5).with(0, 20000));
    rig.at(4);

    expect(read(rig).allBars).toBe("");
  });

  it("files the bar it stopped in", () => {
    const rig = loadListener({ current_song_time: 8 });

    rig.playing(true);
    rig.setSums(oneSecond(0.01, 0.5));
    rig.playing(false);

    expect(read(rig).allBars).toBe("3");
  });

  it("says when the oldest and newest of the bars read were heard", () => {
    const rig = loadListener();

    rig.playing(true);
    rig.setSums(oneSecond(0.01, 0.5));
    rig.clock(5000);
    rig.at(4);
    rig.clock(7000);
    rig.at(8);

    expect(read(rig, { from: 1, to: 2 })).toStrictEqual(
      expect.objectContaining({ firstHeardAt: 5000, lastHeardAt: 7000 }),
    );
  });

  describe("Session clips", () => {
    // Each change lands on a bar line: bar 1 slot 0, bar 2 slot 2, bars 3-4
    // slot 0 again, bars 5-6 no clip.
    function threeLaunches(): Rig {
      const rig = loadListener();

      rig.setSums(oneSecond(0.01, 0.5));
      rig.slot(0);
      rig.playing(true);

      for (const [bar, slot] of [0, 2, 0, 0, -1].entries()) {
        rig.slot(slot);
        rig.at((bar + 1) * 4);
      }

      rig.at(24);

      return rig;
    }

    it("reads a slot's latest run of bars, and lists the slots heard", () => {
      const rig = threeLaunches();

      expect(read(rig, { slot: 0 })).toStrictEqual(
        expect.objectContaining({
          range: [3, 4],
          measuredBars: "3-4",
          allBars: "1-6",
          slots: [0, 2],
          slot: 0,
          seconds: 2,
        }),
      );
      expect(read(rig, { slot: 2 })).toStrictEqual(
        expect.objectContaining({ range: [2, 2], measuredBars: "2" }),
      );
    });

    it("names no bars for a slot it never heard", () => {
      expect(read(threeLaunches(), { slot: 5 })).toStrictEqual(
        expect.objectContaining({ range: [1, 1], measuredBars: "", slot: 5 }),
      );
    });

    it("leaves out a bar whose slot changed mid-bar, not at a bar line", () => {
      const rig = loadListener();

      rig.setSums(oneSecond(0.01, 0.5));
      rig.slot(0);
      rig.playing(true);
      rig.at(2); // half way through bar 1: bar 1 is mixed
      rig.slot(1);
      rig.at(3.8); // just before bar 2's line: the change is bar 2's
      rig.slot(2);
      rig.at(4);
      rig.at(8);

      expect(read(rig, { slot: 2 })).toStrictEqual(
        expect.objectContaining({ measuredBars: "2", slots: [2] }),
      );
      expect(read(rig, { slot: 1 })).toStrictEqual(
        expect.objectContaining({ measuredBars: "" }),
      );
    });

    it("follows the device to its track, from create-device's temp track", () => {
      const rig = loadListener({}, "live_set tracks 7");

      rig.setSums(oneSecond(0.01, 0.5));
      rig.move("live_set tracks 5", 0);
      rig.playing(true);
      rig.at(4);
      rig.at(8);

      expect(read(rig, { slot: 0 })).toStrictEqual(
        expect.objectContaining({ measuredBars: "1-2", slots: [0] }),
      );
    });

    it("picks up a track change at the next bar line", () => {
      const rig = loadListener();

      rig.setSums(oneSecond(0.01, 0.5));
      rig.slot(1);
      rig.playing(true);
      rig.at(2);
      rig.move("live_set tracks 3", 2);
      rig.at(4);
      rig.at(8);

      expect(read(rig, { slot: 1 })).toStrictEqual(
        expect.objectContaining({ measuredBars: "1", slots: [1, 2] }),
      );
      expect(read(rig, { slot: 2 })).toStrictEqual(
        expect.objectContaining({ measuredBars: "2" }),
      );
    });

    it("watches slots only on a regular track", () => {
      const rig = loadListener({}, "live_set master_track");

      rig.setSums(oneSecond(0.01, 0.5));
      rig.slot(0);
      rig.playing(true);
      rig.at(4);

      expect(read(rig, { slot: 0 })).toStrictEqual(
        expect.objectContaining({ measuredBars: "", slots: [] }),
      );
    });
  });

  it("adds bars up, taking the loudest peak", () => {
    const rig = loadListener();

    rig.playing(true);
    rig.setSums(oneSecond(0.01, 0.5));
    rig.at(4);
    rig.setSums(oneSecond(0.01, 0.25));
    rig.at(8);

    expect(read(rig, { from: 1, to: 2 })).toStrictEqual(
      expect.objectContaining({
        measuredBars: "1-2",
        seconds: 2,
        fullSeconds: 4,
        peak: -6,
        lufs: -17.7,
      }),
    );
  });

  // Bars 1-2 at the first power, bar 3 at the second.
  function loudThenQuiet(quiet: number): Rig {
    const rig = loadListener();

    rig.playing(true);
    rig.setSums(oneSecond(0.01, 0.5));
    rig.at(4);
    rig.at(8);
    rig.setSums(oneSecond(quiet, 0.5));
    rig.at(12);

    return rig;
  }

  it("leaves a stretch far quieter than the rest out of the loudness", () => {
    const rig = loudThenQuiet(0.0001);

    // Bars 1-2, and the windows that run on into bar 3.
    expect(read(rig, { from: 1, to: 3 }).lufs).toBe(-18);
    // On its own the quiet bar is the loudness.
    expect(read(rig, { from: 3, to: 3 }).lufs).toBe(-37.7);
  });

  it("reads a part that plays half of each bar near its playing loudness", () => {
    const rig = loadListener();
    const half = [...Array.from({ length: 5 }, () => 0.02), 0, 0, 0, 0, 0];

    rig.playing(true);
    rig.setSums(withSlices(oneSecond(0.005, 0.5), half));
    rig.at(4);

    // -17.7 while it plays; -20.7 averaged over the bar.
    expect(read(rig).lufs).toBe(-19.2);
  });

  it("reads a bar with no whole window as one window", () => {
    const rig = loadListener();

    rig.playing(true);
    rig.setSums(withSlices(oneSecond(0.01, 0.5), [0.02, 0.02]));
    rig.at(4);

    expect(read(rig).lufs).toBe(-17.7);
  });

  it("averages in a bar within 10 LU of the rest", () => {
    const rig = loudThenQuiet(0.0025);

    expect(read(rig, { from: 1, to: 3 }).lufs).toBe(-18.9);
  });

  it("reads silence as the loudness of every bar", () => {
    const rig = loadListener();

    rig.playing(true);
    rig.setSums(oneSecond(1e-9, 1e-4));
    rig.at(4);

    expect(read(rig).lufs).toBe(-87.7);
  });

  it("reads only the bars asked for, and says which of them it has", () => {
    const rig = loadListener();

    rig.playing(true);
    rig.setSums(oneSecond(0.01, 0.5));
    rig.at(4);
    rig.at(12);
    rig.at(16);

    expect(read(rig, { from: 2, to: 5 })).toStrictEqual(
      expect.objectContaining({
        range: [2, 5],
        measuredBars: "2, 4",
        allBars: "1-2, 4",
      }),
    );
    expect(read(rig, { from: 3 })).toStrictEqual(
      expect.objectContaining({
        range: [3, 4],
        measuredBars: "4",
      }),
    );
  });

  // Plays bar 1, goes back, and plays it again with the replay's sums.
  function replayBar1(replay: number[]): Rig {
    const rig = loadListener();

    rig.playing(true);
    rig.setSums(oneSecond(0.01, 0.5));
    rig.at(4);
    rig.at(0);
    rig.setSums(replay);
    rig.at(4);

    return rig;
  }

  it("keeps a bar when a replay catches only a sliver of it", () => {
    const rig = replayBar1(oneSecond(0.01, 0.5).with(0, 1000));

    expect(read(rig, { from: 1, to: 1 })).toStrictEqual(
      expect.objectContaining({ seconds: 1 }),
    );
  });

  it("lets a full replay of a bar replace it", () => {
    const rig = replayBar1(oneSecond(0.0001, 0.5));

    expect(read(rig, { from: 1, to: 1 })).toStrictEqual(
      expect.objectContaining({ lufs: -37.7 }),
    );
  });

  it("counts bars in the Set's time signature", () => {
    const rig = loadListener({ signature_numerator: 3 });

    rig.playing(true);
    rig.setSums(oneSecond(0.01, 0.5));
    rig.at(3);

    expect(read(rig).allBars).toBe("1");
  });
});
