// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { readFileSync } from "node:fs";
import { join } from "node:path";
import vm from "node:vm";
import { KEEP_LAST_VARNAME } from "../listener-device.ts";

export const code = readFileSync(
  join(
    import.meta.dirname,
    "../../../../../max-for-live-device/listener/listener.js",
  ),
  "utf8",
);

export const DEVICE_ID = "42";

export const STATS = 24;

/** The id of the first chain a device is in; the next chain it moves to gets
 * the next number. */
export const FIRST_CHAIN_ID = 7;

/**
 * One second of stereo at 48 kHz: both channels at the same level, no side.
 * @param power - Mean square of each channel
 * @param peak - The biggest sample
 * @returns The stats buffer
 */
export function oneSecond(power: number, peak: number): number[] {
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
export function withSlices(sums: number[], slices: number[]): number[] {
  return [...sums.slice(0, STATS).with(23, slices.length), ...slices];
}

/** Asks the listener for a read. */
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
  /** What gen~ would copy into the stats buffer at the next snap. */
  setSums: (sums: number[]) => void;
  /** From now on, a Task scheduled with a delay waits for elapse(). */
  holdReads: () => void;
  /** Runs the delayed Tasks held so far, and any they schedule. */
  elapse: () => void;
  playing: (on: boolean) => void;
  /** Moves the playhead to a song time in beats. */
  at: (beats: number) => void;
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
  /** Another device is a listener, as it would have told the shared Global. */
  otherListener: (id: string) => void;
  /** A device is deleted: its id no longer answers. */
  gone: (id: string) => void;
  /** The chain gets a new path (tracks shift) but stays the same chain. */
  shift: (trackPath: string) => void;
  /** Max frees the device. */
  free: () => void;
  /** The device ids in the shared listener list. */
  listeners: () => string[];
  /** Max says live.thisdevice's bang, when the rig was made not to. */
  start: () => void;
  /** How many Live API objects the script has made. */
  built: () => number;
  /** Runs what was scheduled to run on the next tick, as Live would. */
  flush: () => void;
  /** Every move_device call: [device, container, index]. */
  moves: string[][];
  /** The chain's devices as the last move left them. */
  chain: () => string[];
}

// What the stand-ins share: Max's state as the script sees it.
interface World {
  trackPath: string;
  playingSlot: number;
  sums: number[];
  /** What the last snap copied: the stats buffer */
  buffer: number[];
  /** Delayed Tasks waiting for elapse(); null runs them at once */
  held: (() => void)[] | null;
  now: number;
  keepLastOn: boolean;
  /** The ids of the devices in the chain the device is in */
  chain: string[];
  state: Record<string, number>;
  replies: unknown[];
  observers: Map<string, (args: unknown[]) => void>;
  // Each watch of a chain's devices, newest last, whichever chain it watched.
  deviceWatches: { chain: string; fn: (args: unknown[]) => void }[];
  /** Live id of each chain by the path it was reached by */
  chainIds: Map<string, string>;
  built: number;
  queued: (() => void)[];
  moves: string[][];
  shared: Map<string, unknown>;
  exists: Set<string>;
}

/**
 * Run listener.js against stand-ins for Max's patcher, buffer~, Task and
 * LiveAPI. A snap copies the sums into the stats buffer. A Task scheduled with
 * a delay runs as soon as it is scheduled, until holdReads(); one for the next
 * tick waits for flush(). As in Max, watching a property reports its value at
 * once.
 * @param song - Song properties that differ from 4/4 at 120 BPM
 * @param firstTrack - The Live path of the track the device starts on
 * @param firstChain - The ids of the devices in the device's chain, its own
 *   included
 * @param start - Whether Max says live.thisdevice's bang right away
 * @returns The rig that drives it
 */
export function loadListener(
  song: Record<string, number> = {},
  firstTrack = "live_set tracks 0",
  firstChain: string[] = [],
  start = true,
): Rig {
  const world: World = {
    trackPath: firstTrack,
    playingSlot: -1,
    sums: Array.from({ length: STATS }, () => 0),
    buffer: Array.from({ length: STATS }, () => 0),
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
    built: 0,
    queued: [],
    moves: [],
    shared: new Map(),
    exists: new Set([DEVICE_ID]),
  };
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
    holdReads: () => {
      world.held = [];
    },
    elapse: () => {
      while (world.held != null && world.held.length > 0) {
        world.held.shift()?.();
      }
    },
    playing: (on) =>
      world.observers.get("is_playing")?.(["is_playing", on ? 1 : 0]),
    at: (beats) => {
      world.state.current_song_time = beats;
      world.observers.get("current_song_time")?.(["current_song_time", beats]);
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
    listeners: () =>
      ((world.shared.get(REGISTRY) as string | undefined) ?? "")
        .split(",")
        .filter((id) => id !== ""),
    shift: (path) => {
      world.chainIds.set(path, chainIdOf(world, world.trackPath));
      world.trackPath = path;
    },
    built: () => world.built,
    ...chainControls(world),
  };
}

// The Rig's calls about the chain the device is in, and Keep Last.
function chainControls(
  world: World,
): Pick<
  Rig,
  | "devices"
  | "leaveFor"
  | "keepLast"
  | "otherListener"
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
    otherListener: (id) => {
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

// Max reports to every watch it still has on a chain, the stale ones too.
function reportDevices(world: World, chain: string): void {
  for (const watch of world.deviceWatches) {
    if (watch.chain === chain) {
      watch.fn(["devices", ...chainReport(world)]);
    }
  }
}

// The Live id of the chain at a path: the same for as long as the path is.
function chainIdOf(world: World, path: string): string {
  if (!world.chainIds.has(path)) {
    world.chainIds.set(path, String(FIRST_CHAIN_ID + world.chainIds.size));
  }

  return world.chainIds.get(path) as string;
}

function chainReport(world: World): unknown[] {
  return world.chain.flatMap((id) => ["id", id]);
}

// The globals Max gives a script.
function sandboxFor(world: World): object {
  return {
    patcher: {
      newdefault: () => ({}),
      getnamed: (name: string) => ({
        message: (selector: string) => {
          if (name === "dsp" && selector === "snap") {
            world.buffer = [...world.sums];
          }
        },
        getvalueof: () => (name === KEEP_LAST_VARNAME ? world.keepLastOn : 0),
      }),
    },
    Buffer: class {
      peek(_channel: number, start: number, count: number): number[] {
        return world.buffer.slice(start, start + count);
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

function liveApiFor(world: World): unknown {
  return class LiveAPI {
    id: string;
    unquotedpath: string;
    #watch: ((args: unknown[]) => void) | null;

    constructor(...args: unknown[]) {
      const path = String(args.at(-1));

      world.built++;
      this.#watch = typeof args[0] === "function" ? (args[0] as never) : null;
      this.id = this.#idOf(path, path.match(/^id (\d+)$/)?.[1]);
      this.unquotedpath =
        path === "this_device canonical_parent" ? world.trackPath : path;
    }

    #idOf(path: string, asked: string | undefined): string {
      if (path === "this_device") {
        return DEVICE_ID;
      }

      if (path === "this_device canonical_parent") {
        return chainIdOf(world, world.trackPath);
      }

      const isChain = [...world.chainIds.values()].includes(asked ?? "");

      return asked == null || isChain || world.exists.has(asked)
        ? (asked ?? "1")
        : "0";
    }

    set property(name: string) {
      if (this.#watch == null) {
        return;
      }

      if (name === "devices") {
        world.deviceWatches.push({ chain: this.id, fn: this.#watch });
        this.#watch(["devices", ...chainReport(world)]);

        return;
      }

      world.observers.set(name, this.#watch);
      this.#watch([name, this.get(name)[0]]);
    }

    get(name: string): unknown[] {
      if (name === "devices") {
        return chainReport(world);
      }

      if (name === "class_name") {
        return ["MxDeviceAudioEffect"];
      }

      return [
        name === "playing_slot_index"
          ? world.playingSlot
          : (world.state[name] ?? 0),
      ];
    }

    call(method: string, ...args: unknown[]): void {
      if (method !== "move_device") {
        return;
      }

      world.moves.push(args.map(String));
      world.chain = [
        ...world.chain.filter((id) => `id ${id}` !== args[0]),
        String(args[0]).slice(3),
      ];
      reportDevices(world, chainIdOf(world, world.trackPath));
    }
  };
}
