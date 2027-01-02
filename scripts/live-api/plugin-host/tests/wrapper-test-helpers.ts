// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { readFileSync } from "node:fs";
import { join } from "node:path";
import vm from "node:vm";
import { LiveObjectCount } from "../../devices/tests/live-object-count.ts";

const wrapperPath = join(
  import.meta.dirname,
  "../../../../max-for-live-device/plugin-host/wrapper.js",
);
const wrapperCode = readFileSync(wrapperPath, "utf8");

export interface Rig {
  run: (code: string) => unknown;
  /** Names the plug-in's params, as vst~ then lists them each time it's asked */
  nameParams: (...names: string[]) => void;
  writes: string[];
  mirror: { state: string };
  stored: { state: string | null };
  failWrites: { on: boolean };
  cancelled: () => number;
  /** Messages sent to the slot prepends, as [box, ...args] */
  prepends: unknown[][];
  /** The slot dials' values, by box name */
  dials: Record<string, number>;
  /** Messages sent to the slot dials and the panel's knobs, as [box, ...args] */
  sent: unknown[][];
  /** A panel box's place in the panel, by box name, when a test moves it */
  rects: Record<string, number[]>;
  /** The Live device's name, as `this_device` reports it (null: unreadable),
   * and its id */
  device: { name: string | null; id: string };
  /** The panel's name row: its text and hidden flag */
  nameRow: { text: string | null; hidden: number | null };
  /** LiveAPI objects made with a callback, to observe a property */
  observers: { callback: unknown; path: unknown; api: { property: unknown } }[];
  /** Every LiveAPI object the wrapper built */
  liveObjects: LiveObjectCount;
  /** Whether vst~ takes a restored state (off: the plug-in ignores it) */
  restores: { take: boolean };
  /** What the wrapper posted to the Max console */
  posts: string[];
  /** What vst~'s currentplug reads (null: nothing loaded) */
  plug: { current: string | null };
  /** The stored vstname dict (null: nothing stored) */
  storedName: { dict: Record<string, unknown> | null };
  /** Each state sent to vst~ to restore, taken or not */
  restored: string[];
  /** Each Task the wrapper made, in order */
  tasks: TaskStub[];
  /** The panel boxes whose `hidden` the wrapper set, by box name */
  hidden: Record<string, unknown>;
  /** Calls the listener the wrapper put on vst~'s currentplug attribute */
  firePlugChange: () => void;
}

/** A Max Task that never runs on its own: a test calls `fn` */
export interface TaskStub {
  fn?: () => void;
  /** The delay of the last schedule() (null: not scheduled, or cancelled) */
  scheduledWith: number | null;
}

/**
 * Runs wrapper.js against stand-ins for the Max objects it talks to.
 * @param plugin - The loaded plug-in's name, or null for none
 * @param outlet - What the wrapper's `outlet()` calls do
 * @param baked - Experimental: the wrapper's BAKED value, as a generated device has it
 * @param globals - More globals for the wrapper's scope, replacing the rig's own
 * @returns A rig to run code in the wrapper's scope and inspect what it did
 */
export function loadWrapper(
  plugin: string | null = "Plug",
  outlet: (...args: unknown[]) => void = () => {},
  baked?: unknown,
  globals: Record<string, unknown> = {},
): Rig {
  const writes: string[] = [];
  const mirror = { state: '{"snapshot":{"a":1}}' };
  const stored: { state: string | null } = { state: null };
  const failWrites = { on: false };
  const prepends: unknown[][] = [];
  const dials: Record<string, number> = {};
  const sent: unknown[][] = [];
  const rects: Record<string, number[]> = {};
  const device: Rig["device"] = { name: "Plug", id: "1" };
  const nameRow: Rig["nameRow"] = { text: null, hidden: null };
  const observers: Rig["observers"] = [];
  const liveObjects = new LiveObjectCount();
  const restores = { take: true };
  const posts: string[] = [];
  const plug: Rig["plug"] = { current: plugin };
  const storedName: Rig["storedName"] = { dict: null };
  const restored: string[] = [];
  const tasks: TaskStub[] = [];
  const hidden: Rig["hidden"] = {};
  const listeners: Listener[] = [];
  let cancels = 0;
  const Dict = sharedDictStub();
  const Task = taskStub(() => cancels++, tasks);
  const objects: Record<string, unknown> = {
    pluginname: nameRowBox(nameRow),
    vststate: {
      // One read of stored.state per call, so a test can count the calls.
      getvalueof: () => {
        const { state } = stored;

        return state == null ? 0 : { stringify: () => state };
      },
      message: (_selector: string, name: string) => {
        if (failWrites.on) {
          throw new Error("boom");
        }

        const json = new Dict(name).stringify();

        stored.state = json;
        writes.push(json);
      },
    },
    vstname: { getvalueof: () => dictStub(storedName.dict) },
    vst: {
      getattr: () => plug.current,
      getvalueof: () => ({ stringify: () => mirror.state }),
    },
  };
  const run = (code: string): unknown => vm.runInContext(code, context);
  const params = paramList(run, outlet);
  const context = vm.createContext({
    Task,
    Dict,
    MaxobjListener: listenerStub(listeners),
    LiveAPI: liveApiStub(device, observers, liveObjects),
    post: (text: string) => posts.push(text),
    outlet: params.outlet,
    patcher: {
      getnamed: (name: string) =>
        objects[name] ??
        generatedBox(name, { prepends, dials, sent, rects, hidden }),
      newdefault: () => ({
        message: (name: string, source: string) => {
          if (name !== "dictionary") {
            return;
          }

          const json = new Dict(source).stringify();

          restored.push(json);

          if (restores.take) {
            mirror.state = json;
          }
        },
      }),
      remove: () => {},
    },
    ...globals,
  });

  // Named, so coverage can attribute it to wrapper.js.
  vm.runInContext(withBaked(baked), context, { filename: wrapperPath });
  // As after the Set has loaded; a test of the load itself sets it back.
  vm.runInContext("adopted = true; liveReady = true;", context);

  return {
    run,
    nameParams: params.name,
    writes,
    mirror,
    stored,
    failWrites,
    cancelled: () => cancels,
    prepends,
    dials,
    sent,
    rects,
    device,
    nameRow,
    observers,
    liveObjects,
    restores,
    posts,
    plug,
    storedName,
    restored,
    tasks,
    hidden,
    firePlugChange: () => firePlugListeners(listeners),
  };
}

/**
 * The params vst~ lists when asked, on top of what a test's outlet does.
 * @param run - Runs code in the wrapper's scope
 * @param outlet - The test's outlet
 * @returns The wrapper's outlet, and what names the params
 */
function paramList(
  run: Rig["run"],
  outlet: (...args: unknown[]) => void,
): { outlet: (...args: unknown[]) => void; name: Rig["nameParams"] } {
  let listed: string[] = [];

  return {
    outlet: (...args) => {
      if (args[1] === "params" && listed.length > 0) {
        run(`pname(...${JSON.stringify(listed)})`);
      }

      outlet(...args);
    },
    name: (...names) => {
      listed = names;
      run("loadNames()");
    },
  };
}

interface Listener {
  attr: unknown;
  fire: () => void;
}

/**
 * Calls the listeners on vst~'s currentplug attribute.
 * @param listeners - The listeners the wrapper made
 */
function firePlugListeners(listeners: Listener[]): void {
  for (const listener of listeners) {
    if (listener.attr === "currentplug") {
      listener.fire();
    }
  }
}

/**
 * A MaxobjListener that records its callback, for a test to call.
 * @param listeners - Where each listener made goes
 * @returns The MaxobjListener class
 */
function listenerStub(
  listeners: Listener[],
): new (...args: unknown[]) => object {
  // (object, callback) or (object, attribute, callback)
  return class {
    constructor(_object: unknown, ...rest: unknown[]) {
      const fire = rest.at(-1) as () => void;

      listeners.push({ attr: rest.length > 1 ? rest[0] : null, fire });
    }
  };
}

/**
 * The panel's name row, recording what the wrapper shows in it.
 * @param nameRow - Where the row's text and hidden state go
 * @returns The box
 */
function nameRowBox(nameRow: Rig["nameRow"]): object {
  return {
    message: (_set: string, text: string) => {
      nameRow.text = text;
    },
    set hidden(value: number) {
      nameRow.hidden = value;
    },
  };
}

/**
 * wrapper.js as a generated device has it.
 * @param baked - The BAKED value (null: a plug-in host device)
 * @returns The wrapper code
 */
function withBaked(baked: unknown): string {
  if (baked == null) {
    return wrapperCode;
  }

  const line = "const BAKED = null;";

  if (wrapperCode.split(line).length !== 2) {
    throw new Error(`wrapper.js needs one '${line}' line`);
  }

  return wrapperCode.replace(
    line,
    () => `const BAKED = ${JSON.stringify(baked)};`,
  );
}

/**
 * A LiveAPI that reads the device's name and id, and records observers.
 * @param device - The Live device's name (null: unreadable) and id
 * @param observers - Where LiveAPI objects made with a callback go
 * @param built - Where every LiveAPI object made goes
 * @returns The LiveAPI class
 */
function liveApiStub(
  device: Rig["device"],
  observers: Rig["observers"],
  built: LiveObjectCount,
): new (...args: unknown[]) => object {
  return class {
    property: unknown;
    path: unknown;
    constructor(...args: unknown[]) {
      const [callback] = args;

      this.path = args.at(-1);
      built.add(this);

      if (typeof callback === "function") {
        observers.push({ callback, path: this.path, api: this });
      }
    }

    get id(): string {
      return this.path === "" ? "0" : device.id;
    }

    goto(path: string): void {
      this.path = path;
    }

    getcount = () => 0;
    get = () => {
      if (device.name == null) {
        throw new Error("not ready");
      }

      return [device.name];
    };
  };
}

/**
 * What the wrapper sent one slot dial or panel box.
 * @param rig - The wrapper rig
 * @param box - The box's scripting name
 * @returns The arguments of each message, in order
 */
export function sentTo(rig: Rig, box: string): unknown[][] {
  return rig.sent.filter(([name]) => name === box).map(([, ...args]) => args);
}

/**
 * Mark the loaded plug-in as learned normal, as the wrapper leaves one: no
 * noise zone, and the length of the state it reads now.
 * @param rig - The wrapper rig
 */
export function makeNormal(rig: Rig): void {
  rig.run(
    "lag = { plugin: loadedPlugin(), late: false, tries: 2, normals: 2, zone: new Set(), length: readState().length, clean: false };",
  );
}

/**
 * A plug-in state as vst~ reports it, for plug-in id 7.
 * @param blob - The plug-in's own state
 * @returns The state's JSON
 */
export function blobState(blob: string): string {
  return JSON.stringify({ snapshot: { pluginsaveduniqueid: 7, blob } });
}

/**
 * That state as the wrapper stores it in the Set, its blob in parts.
 * @param blob - The plug-in's own state
 * @returns The stored JSON
 */
export function blobStoredForm(blob: string): string {
  return JSON.stringify({
    snapshot: { pluginsaveduniqueid: 7, blobparts: [blob] },
  });
}

/** The stored state, the plug-in's defaults, and an edit, as vst~ reports them */
export const SAVED = blobState("SAVED");
export const DEFAULTS = blobState("DEFAULTS");
export const EDITED = blobState("EDITED");

// Where a panel box answers that it is, unless a test moves it.
const PANEL_RECT = [4, 67, 56, 24];

/**
 * A box the build script generates per slot or per knob.
 * @param name - The box's scripting name
 * @param rig - Where the box records what it is sent, and reads its state
 * @returns The box, or undefined when the name isn't a generated one
 */
function generatedBox(
  name: string,
  rig: Pick<Rig, "prepends" | "dials" | "sent" | "rects" | "hidden">,
): object | undefined {
  const message = (...args: unknown[]): number =>
    rig.sent.push([name, ...args]);

  if (name.startsWith("slotprep")) {
    return {
      message: (...args: unknown[]) => rig.prepends.push([name, ...args]),
    };
  }

  if (name.startsWith("slotdial")) {
    return { message, getvalueof: () => rig.dials[name] ?? 0 };
  }

  if (name.startsWith("knob")) {
    return {
      message,
      getattr: () => rig.rects[name] ?? PANEL_RECT,
      set hidden(value: unknown) {
        rig.hidden[name] = value;
      },
    };
  }

  return undefined;
}

/**
 * A Task that never runs on its own: a test calls `fn`.
 * @param onCancel - Called for each cancel()
 * @param made - Where each Task made goes
 * @returns The Task class
 */
function taskStub(
  onCancel: () => void,
  made: TaskStub[],
): new (fn?: () => void) => object {
  return class implements TaskStub {
    interval = 0;
    scheduledWith: number | null = null;
    constructor(readonly fn?: () => void) {
      made.push(this);
    }

    schedule(delay?: number): void {
      this.scheduledWith = delay ?? 0;
    }

    repeat(): void {}
    cancel(): void {
      this.scheduledWith = null;
      onCancel();
    }
  };
}

/**
 * What a pattr holding a dict answers getvalueof() with.
 * @param dict - The dict's entries (null: nothing stored)
 * @returns A dict to read with get(), or 0 as an empty pattr answers
 */
function dictStub(dict: Record<string, unknown> | null): unknown {
  return dict == null ? 0 : { get: (key: string) => dict[key] };
}

function sharedDictStub() {
  const dictionaries = new Map<string, string>();

  let next = 0;

  return class Dict {
    constructor(readonly name = `dict-${next++}`) {}

    parse(json: string): void {
      dictionaries.set(this.name, json);
    }

    stringify(): string {
      return dictionaries.get(this.name) ?? "{}";
    }

    freepeer(): void {}
  };
}
