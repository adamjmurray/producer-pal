// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

// The LiveAPI stand-in the listener rig gives listener.js.

import { type LiveObjectCount } from "../../tests/live-object-count.ts";

export const DEVICE_ID = "42";

/** The id of the first chain a device is in; the next chain it moves to gets
 * the next number. */
export const FIRST_CHAIN_ID = 7;

// What the stand-ins share: Max's state as the script sees it.
export interface World {
  trackPath: string;
  playingSlot: number;
  sums: number[];
  /** What the last snap copied: the stats buffer */
  buffer: number[];
  /** Delayed Tasks waiting for elapse(); null runs them at once */
  held: (() => void)[] | null;
  /** How many snaps gen~ has been sent */
  snaps: number;
  /** Whether the device is on: off, gen~ runs no audio and takes no snap */
  deviceOn: boolean;
  /** The number of the last snap sent */
  lastSnap: number;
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
        throw new Error("the listener only clears paths");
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
