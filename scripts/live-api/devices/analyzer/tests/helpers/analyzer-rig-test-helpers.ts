// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import vm from "node:vm";
import { KEEP_LAST_VARNAME } from "../../analyzer-device.ts";
import { LiveObjectCount } from "../../../tests/live-object-count.ts";
import {
  counterOf,
  emptyBuffer,
  endStretch,
  hearStart,
  hearStop,
  moveTo,
  startOver,
} from "./analyzer-fake-gen-test-helpers.ts";
import { code, constant } from "./analyzer-script-test-helpers.ts";
import {
  DEVICE_ID,
  type World,
  chainIdOf,
  liveApiFor,
  reportDevices,
} from "./analyzer-live-api-test-helpers.ts";

export { DEVICE_ID };

/** How many numbers gen~ copies before the loudness slices. */
export const STATS = constant("STATS");

const SLICES_AT = constant("SLICES_AT");
const MAX_SLICES = constant("MAX_SLICES");
const PIECE_SIZE = constant("PIECE_SIZE");

/** Where the eight level counts start in the stats buffer. */
export const BINS = constant("BINS");

/**
 * One second of stereo at 48 kHz: both channels at the same level, no side.
 * @param power - Mean square of each channel
 * @param peak - The biggest sample
 * @param above - Samples above -3, -6, ... -24 dBFS (eight counts)
 * @returns One piece of the stats buffer
 */
export function oneSecond(
  power: number,
  peak: number,
  above: number[] = [],
): number[] {
  const n = 48000;
  const sums = Array.from({ length: STATS }, () => 0);

  sums[0] = n;
  sums.splice(1, 3, power * n, power * n, power * n);
  sums[4] = peak;
  sums.splice(5, 3, power * n, power * n, power * n);
  sums.splice(8, 7, ...Array.from({ length: 7 }, () => (power * n) / 7));
  sums.splice(
    15,
    6,
    ...[1, 0, 1, 0, 1, 0.01].map((x) => (x * power * n) / 3.01),
  );
  sums[22] = 48000;
  sums.splice(BINS, above.length, ...above);

  // K-weighting leaves a 1 kHz tone as it is: both channels' power.
  return withSlices(
    sums,
    Array.from({ length: 10 }, () => 2 * power),
  );
}

/**
 * @param sums - One piece of the stats buffer
 * @param slices - K-weighted mean power of each 100 ms slice
 * @param peaks - Peak of each slice; every one the bar's peak by default
 * @returns The piece with those slices after the stats
 */
export function withSlices(
  sums: number[],
  slices: number[],
  peaks: number[] = slices.map(() => sums[4] ?? 0),
): number[] {
  const piece = Array.from({ length: PIECE_SIZE }, () => 0);

  piece.splice(0, STATS, ...sums.slice(0, STATS).with(23, slices.length));
  piece.splice(SLICES_AT, slices.length, ...slices);
  piece.splice(SLICES_AT + MAX_SLICES, peaks.length, ...peaks);

  return piece;
}

/** Asks the analyzer for a read. */
export const read = (
  rig: Rig,
  args: Record<string, unknown> = {},
): Record<string, unknown> =>
  rig.ask({ deviceId: DEVICE_ID, op: "listener_read", ...args }) as Record<
    string,
    unknown
  >;

export interface Rig {
  /** Sends a request over the bus; returns the reply, or null for none. */
  ask: (request: Record<string, unknown>, raw?: string) => unknown;
  /** What gen~ writes for each stretch from now on: from where the playhead
   * entered a bar to where it leaves it, or stops. */
  setSums: (sums: number[]) => void;
  /** From now on, gen~ hears a stop, and a Task scheduled with a delay runs, only
   * at elapse(). */
  holdReads: () => void;
  /** gen~ hears the stop; runs the Tasks held so far, and any they schedule. */
  elapse: () => void;
  /** Runs only the oldest of them, before gen~ hears the stop. */
  elapseOnce: () => void;
  playing: (on: boolean) => void;
  /** Moves the playhead to a song time in beats: gen~ hears it, Live says it. */
  at: (beats: number) => void;
  /** gen~ starts over, counting everything from 0. */
  startOver: () => void;
  /** Only gen~ hears it. */
  hear: (beats: number) => void;
  /** Only Live says it. */
  say: (beats: number) => void;
  /** The last values gen~ was sent, by name. */
  sent: Record<string, number>;
  /** Changes the Set's tempo. */
  tempo: (bpm: number) => void;
  /** Sets the clock Date.now() reads, in ms. */
  clock: (ms: number) => void;
  /** The track's playing Session clip slot changes; -1 for none. */
  slot: (index: number) => void;
  /** Moves the device to another track, playing the given slot. */
  move: (trackPath: string, playingSlot: number) => void;
  /** The ids of the devices in the chain the device is in now, reported. */
  devices: (ids: string[], chainPath?: string) => void;
  /** The device leaves for another chain, which the chain it left reports. */
  leaveFor: (trackPath: string) => void;
  /** Turns the Keep Last toggle on or off. */
  keepLast: (on: boolean) => void;
  /** Another device is an analyzer, as it would have told the shared Global. */
  otherAnalyzer: (id: string) => void;
  /** A device is deleted: its id no longer answers. */
  gone: (id: string) => void;
  /** The chain gets a new path (tracks shift) but stays the same chain. */
  shift: (trackPath: string) => void;
  /** Max frees the device. */
  free: () => void;
  /** The device ids in the shared analyzer list. */
  analyzers: () => string[];
  /** Max says live.thisdevice's bang, when the rig was made not to. */
  start: () => void;
  /** How many Live API objects the script has made. */
  built: () => number;
  /** How many of them still point somewhere, each keeping a Live listener armed. */
  pointing: () => number;
  /** Runs what was scheduled to run on the next tick, as Live would. */
  flush: () => void;
  /** Every move_device call: [device, container, index]. */
  moves: string[][];
  /** The chain's devices as the last move left them. */
  chain: () => string[];
}

/** What the script sees of the latencies in a Set; see World. */
export type Delays = Pick<World, "latencies" | "devicePath"> &
  Partial<Pick<World, "groups">>;

const NO_DELAYS: Delays = { latencies: {}, devicePath: "this_device" };

/**
 * Run analyzer.js against stand-ins for Max's patcher, buffer~, Task and
 * LiveAPI. gen~ writes one piece per stretch of a bar, where the real one writes
 * one per beat. A Task scheduled with a delay runs as soon as it is scheduled,
 * until holdReads(); one for the next tick waits for flush(). As in Max, watching
 * a property reports its value at once.
 * @param song - Song properties that differ from 4/4 at 120 BPM
 * @param firstTrack - The Live path of the track the device starts on
 * @param firstChain - The ids of the devices in the device's chain, its own
 *   included
 * @param start - Whether Max says live.thisdevice's bang right away
 * @param delays - The latency of the Set's devices, and where this one is
 * @returns The rig that drives it
 */
export function loadAnalyzer(
  song: Record<string, number> = {},
  firstTrack = "live_set tracks 0",
  firstChain: string[] = [],
  start = true,
  delays: Delays = NO_DELAYS,
): Rig {
  const world = newWorld(song, firstTrack, firstChain, delays);
  const context = vm.createContext(sandboxFor(world)) as unknown as {
    bang: () => void;
    request: (id: string, json: string) => void;
    notifydeleted: () => void;
  };

  vm.runInContext(code, context);

  if (start) {
    context.bang();
  }

  return {
    ask: (request, raw) => {
      world.replies.length = 0;
      context.request("1", raw ?? JSON.stringify(request));

      return world.replies[0] ?? null;
    },
    setSums: (next) => {
      world.sums = next;
    },
    sent: world.sent,
    holdReads: () => {
      world.held = [];
    },
    elapse: () => {
      hearStop(world);

      while (world.held != null && world.held.length > 0) {
        world.held.shift()?.();
      }
    },
    elapseOnce: () => {
      world.held?.shift()?.();
    },
    playing: (on) => {
      world.state.is_playing = on ? 1 : 0;

      if (on) {
        hearStart(world);
      } else {
        world.stopHeard = false;
        endStretch(world);

        if (world.held == null) {
          hearStop(world);
        }
      }

      world.observers.get("is_playing")?.(["is_playing", on ? 1 : 0]);
    },
    at: (beats) => {
      moveTo(world, beats);
      sayTime(world, beats);
    },
    hear: (beats) => {
      moveTo(world, beats);
      world.state.current_song_time = beats;
    },
    startOver: () => startOver(world),
    say: (beats) => sayTime(world, beats),
    tempo: (bpm) => {
      world.state.tempo = bpm;
    },
    clock: (ms) => {
      world.now = ms;
    },
    slot: (index) => {
      world.playingSlot = index;
      world.observers.get("playing_slot_index")?.([
        "playing_slot_index",
        index,
      ]);
    },
    move: (path, slot) => {
      world.trackPath = path;
      world.playingSlot = slot;
    },
    start: () => context.bang(),
    free: () => context.notifydeleted(),
    analyzers: () =>
      ((world.shared.get(REGISTRY) as string | undefined) ?? "")
        .split(",")
        .filter((id) => id !== ""),
    shift: (path) => {
      world.chainIds.set(path, chainIdOf(world, world.trackPath));
      world.trackPath = path;
    },
    built: () => world.objects.built,
    pointing: () => world.objects.pointing(),
    ...chainControls(world),
  };
}

function sayTime(world: World, beats: number): void {
  world.state.current_song_time = beats;
  world.observers.get("current_song_time")?.(["current_song_time", beats]);
}

// The Rig's calls about the chain the device is in, and Keep Last.
function chainControls(
  world: World,
): Pick<
  Rig,
  | "devices"
  | "leaveFor"
  | "keepLast"
  | "otherAnalyzer"
  | "gone"
  | "flush"
  | "moves"
  | "chain"
> {
  return {
    devices: (ids, chainPath = world.trackPath) => {
      world.chain = ids;
      reportDevices(world, chainIdOf(world, chainPath));
    },
    leaveFor: (path) => {
      const left = chainIdOf(world, world.trackPath);

      world.trackPath = path;
      world.chain = [];

      for (const watch of world.deviceWatches) {
        if (watch.chain === left) {
          watch.fn(["devices", "id", "0"]);
        }
      }
    },
    keepLast: (on) => {
      world.keepLastOn = on;
    },
    otherAnalyzer: (id) => {
      const known = (world.shared.get(REGISTRY) as string | undefined) ?? "";

      world.exists.add(id);
      world.shared.set(
        REGISTRY,
        [...known.split(","), id].filter((x) => x !== "").join(","),
      );
    },
    gone: (id) => {
      world.exists.delete(id);
    },
    flush: () => {
      while (world.queued.length > 0) {
        world.queued.shift()?.();
      }
    },
    moves: world.moves,
    chain: () => world.chain,
  };
}

const REGISTRY = "ppal-listener-ids";

// The globals Max gives a script.
function sandboxFor(world: World): object {
  return {
    patcher: {
      newdefault: () => ({}),
      getnamed: (name: string) => ({
        message: (selector: string, value: unknown) => {
          if (name === "dsp" && selector !== "stats") {
            world.sent[selector] = Number(value);
          }
        },
        getvalueof: () => (name === KEEP_LAST_VARNAME ? world.keepLastOn : 0),
      }),
    },
    Buffer: class {
      peek(_channel: number, start: number, count: number): unknown {
        world.buffer[constant("COUNTER")] = counterOf(world);

        // As in Max, one value comes bare.
        return count === 1
          ? (world.buffer[start] ?? 0)
          : world.buffer.slice(start, start + count);
      }
    },
    Task: class {
      #fn: () => void;

      constructor(fn: () => void) {
        this.#fn = fn;
      }

      schedule(delay = 0): void {
        if (delay === 0) {
          world.queued.push(this.#fn);
        } else if (world.held != null) {
          world.held.push(this.#fn);
        } else {
          this.#fn();
        }
      }

      cancel(): void {
        world.held = world.held?.filter((fn) => fn !== this.#fn) ?? null;
      }
    },
    Global: class {
      constructor(public name: string) {}

      get ids(): unknown {
        return world.shared.get(this.name);
      }

      set ids(value: unknown) {
        world.shared.set(this.name, value);
      }
    },
    LiveAPI: liveApiFor(world),
    messnamed: (_channel: string, _op: string, _id: string, json: string) => {
      world.replies.push(JSON.parse(json));
    },
    post: () => {},
    Date: { now: () => world.now },
  };
}

function newWorld(
  song: Record<string, number>,
  firstTrack: string,
  firstChain: string[],
  delays: Delays,
): World {
  return {
    trackPath: firstTrack,
    playingSlot: -1,
    sums: Array.from({ length: PIECE_SIZE }, () => 0),
    buffer: emptyBuffer(),
    written: 0,
    runs: 0,
    hearing: null,
    stopHeard: true,
    sent: {},
    latencies: delays.latencies,
    groups: delays.groups ?? {},
    devicePath: delays.devicePath,
    held: null,
    now: 1000,
    keepLastOn: true,
    chain: firstChain,
    state: {
      signature_numerator: 4,
      signature_denominator: 4,
      tempo: 120,
      current_song_time: 0,
      ...song,
    },
    replies: [],
    observers: new Map(),
    deviceWatches: [],
    chainIds: new Map(),
    objects: new LiveObjectCount(),
    queued: [],
    moves: [],
    shared: new Map(),
    exists: new Set([DEVICE_ID]),
  };
}
