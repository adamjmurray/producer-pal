// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

// The LiveAPI stand-in the analyzer rig gives analyzer.js.

import { type LiveObjectCount } from "../../../tests/live-object-count.ts";

export const DEVICE_ID = "42";

/** The id of the first chain a device is in; the next chain it moves to gets
 * the next number. */
export const FIRST_CHAIN_ID = 7;

// What the stand-ins share: Max's state as the script sees it.
export interface World {
  trackPath: string;
  playingSlot: number;
  sums: number[];
  /** The stats buffer */
  buffer: number[];
  /** How many pieces gen~ has written, and the transport starts it heard */
  written: number;
  runs: number;
  /** The stretch of the bar gen~ is in, in beats; null while stopped */
  hearing: { from: number; to: number } | null;
  /** Whether gen~ has heard the last stop */
  stopHeard: boolean;
  sent: Record<string, number>;
  /** The latency (samples) of the devices on each chain, by the chain's path */
  latencies: Record<string, number[]>;
  /** The path of the group each track is in, by the track's path */
  groups: Record<string, string>;
  /** Where the device itself is, for a Set that says so */
  devicePath: string;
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
  /** Every Live API object made, whether it still points somewhere */
  objects: LiveObjectCount;
  queued: (() => void)[];
  moves: string[][];
  shared: Map<string, unknown>;
  exists: Set<string>;
}

/**
 * Report the chain's devices to every watch Max still has on it, stale ones too.
 * @param world - The rig's state
 * @param chain - The id of the chain that changed
 */
export function reportDevices(world: World, chain: string): void {
  for (const watch of world.deviceWatches) {
    if (watch.chain === chain) {
      watch.fn(["devices", ...chainReport(world)]);
    }
  }
}

/**
 * The Live id of the chain at a path: the same for as long as the path is.
 * @param world - The rig's state
 * @param path - The chain's path
 * @returns Its id
 */
export function chainIdOf(world: World, path: string): string {
  if (!world.chainIds.has(path)) {
    world.chainIds.set(path, String(FIRST_CHAIN_ID + world.chainIds.size));
  }

  return world.chainIds.get(path) as string;
}

function chainReport(world: World): unknown[] {
  return world.chain.flatMap((id) => ["id", id]);
}

// What Live says of a property of the object at a path.
function propertyOf(world: World, path: string, name: string): unknown[] {
  if (name === "devices") {
    return chainReport(world);
  }

  if (name === "class_name") {
    return ["MxDeviceAudioEffect"];
  }

  if (name === "latency_in_samples") {
    const [, chain, at] = /^(.*) devices (\d+)$/.exec(path) ?? [];

    return [world.latencies[chain ?? ""]?.[Number(at)]];
  }

  if (name === "can_have_chains") {
    return [chainsIn(world, path) > 0 ? 1 : 0];
  }

  const group = world.groups[path];

  if (name === "group_track") {
    return ["id", group == null ? "0" : chainIdOf(world, group)];
  }

  if (name === "is_foldable") {
    return [Object.values(world.groups).includes(path) ? 1 : 0];
  }

  return [
    name === "playing_slot_index"
      ? world.playingSlot
      : (world.state[name] ?? 0),
  ];
}

/**
 * A LiveAPI class that reads and watches the rig's state.
 * @param world - The rig's state
 * @returns The class, for the script's globals
 */
export function liveApiFor(world: World): unknown {
  return class LiveAPI {
    unquotedpath = "";
    #id = "0";
    #watch: ((args: unknown[]) => void) | null;
    #property: string | null = null;

    constructor(...args: unknown[]) {
      world.objects.add(this);
      this.#watch = typeof args[0] === "function" ? (args[0] as never) : null;
      this.#point(String(args.at(-1)));
    }

    get id(): string {
      return this.#id;
    }

    // As in Live, a bare id retargets, and a bad one leaves it where it was.
    set id(value: string) {
      if (this.#idOf("", value) !== "0") {
        this.#point(`id ${value}`);
      }
    }

    get path(): string {
      return this.unquotedpath;
    }

    set path(value: string) {
      if (value !== "") {
        throw new Error("the analyzer only clears paths");
      }

      this.#id = "0";
      this.unquotedpath = "";

      // The worst case: Live reports the watched property once more, empty.
      if (this.#watch != null && this.#property != null) {
        this.#watch([this.#property]);
      }
    }

    // As in Live, goto ignores an "id N".
    goto(path: string): void {
      if (!/^id \d+$/.test(path)) {
        this.#point(path);
      }
    }

    #point(path: string): void {
      this.#id = this.#idOf(path, path.match(/^id (\d+)$/)?.[1]);
      this.unquotedpath =
        path === "this_device canonical_parent" ? world.trackPath : path;

      if (path === "this_device") {
        this.unquotedpath = world.devicePath;
      } else if (path in world.latencies) {
        this.#id = chainIdOf(world, path);
      }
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

      this.#property = name;

      if (name === "devices") {
        world.deviceWatches.push({ chain: this.id, fn: this.#watch });
        this.#watch(["devices", ...chainReport(world)]);

        return;
      }

      world.observers.set(name, this.#watch);
      this.#watch([name, this.get(name)[0]]);
    }

    get(name: string): unknown[] {
      return propertyOf(world, this.unquotedpath, name);
    }

    getcount(list: string): number {
      if (list === "chains") {
        return chainsIn(world, this.unquotedpath);
      }

      return list === "devices"
        ? (world.latencies[this.unquotedpath]?.length ?? 0)
        : Object.keys(world.latencies).filter((path) =>
            new RegExp(`^live_set ${list} \\d+$`).test(path),
          ).length;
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

// How many chains the rack at a path has: those the test gave latencies.
function chainsIn(world: World, path: string): number {
  return Object.keys(world.latencies).filter(
    (chain) => chain.replace(/ chains \d+$/, "") === path && chain !== path,
  ).length;
}
