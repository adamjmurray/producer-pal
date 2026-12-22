// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// A wrapper.js rig for a generated device (one with a plug-in baked in).
//
// No vitest fake timers: the wrapper runs in its own vm context, with its own
// Date, and its Tasks are stubs. So the rig has a clock a test moves by hand
// (`advance`), and a Task fires when a test calls its `fn`.

import { LiveObjectCount } from "../../../devices/tests/live-object-count.ts";
import { loadWrapper, type Rig } from "../wrapper-test-helpers.ts";

/** What a generated device bakes in: three dials on two pages */
export const BAKED = {
  load: { file: "Plug", synth: true },
  slots: {
    "1": { index: 10, name: "Cutoff", label: "Cut" },
    "2": { index: 11, name: "Resonance", label: "Reso" },
    "3": { index: 12, name: "Env Attack", label: "Atk" },
  },
  pages: [
    { name: "Filter", first: 1, count: 2 },
    { name: "Env", first: 3, count: 1 },
  ],
};

// Live's params for the device: "Device On" first, then a dial per slot.
const LIVE_PARAMS = ["Device On", "Cutoff", "Resonance", "Env Attack"];

/** The Live API's side of the rig */
export interface FakeLive {
  /** The device's param names, in Live's order */
  params: string[];
  /** Each param's automation_state (missing: 0) */
  automation: Record<number, number>;
  /** `<path> <method>` of each call made */
  calls: string[];
  /** Each `set("value")` made, as [param, value] */
  sets: [number, unknown][];
  /** The device's path, as a request sends it */
  devicePath: string;
  /** Make set() throw */
  failSet: boolean;
  /** Make getcount() throw */
  failCount: boolean;
  /** Every LiveAPI object the wrapper built */
  objects: LiveObjectCount;
}

/** One request the wrapper made with XMLHttpRequest */
export interface FakeRequest {
  method: string;
  url: string;
  port: number;
  /** The JSON the wrapper sent */
  body: {
    device_path: string;
    values: [number, number][];
    expect: [number, number][];
    skip_automated: boolean;
  };
  /** Answers the request */
  answer: (status: number, text?: string) => void;
  /** A change of readyState that isn't the last one */
  progress: () => void;
}

export interface BakedRig {
  rig: Rig;
  live: FakeLive;
  requests: FakeRequest[];
  /** Moves the rig's clock on */
  advance: (ms: number) => void;
  /** What the wrapper sent a panel or dial box, as the arguments of each message */
  sentTo: (box: string) => unknown[][];
  /** The wrapper's follow log */
  log: () => string[];
  /** What the wrapper sent the plug-in, without the outlet number */
  toPlugin: unknown[][];
  /** Values the plug-in answers a `get` with, by param index */
  plugin: Record<number, { value: number; display: string }>;
}

/**
 * A rig whose wrapper has the plug-in baked in, its slots routed, and a clock
 * at 100 s.
 * @param baked - What the device bakes in
 * @returns The rig and what drives its Live API, remote script and plug-in
 */
export function bakedRig(baked: unknown = BAKED): BakedRig {
  const live: FakeLive = {
    params: [...LIVE_PARAMS],
    automation: {},
    calls: [],
    sets: [],
    devicePath: "live_set tracks 0 devices 1",
    failSet: false,
    failCount: false,
    objects: new LiveObjectCount(),
  };
  const requests: FakeRequest[] = [];
  const plugin: BakedRig["plugin"] = {};
  const toPlugin: unknown[][] = [];
  const rig: Rig = loadWrapper(
    "Plug",
    (_outlet, ...args) => {
      const [message, index] = args;

      toPlugin.push(args);

      const answer = plugin[index as number];

      if (message === "get" && answer != null) {
        rig.run(
          `pval(${String(index)}, ${answer.value}, ${JSON.stringify(answer.display)})`,
        );
      }
    },
    baked,
    { LiveAPI: liveApi(live), XMLHttpRequest: xhr(requests) },
  );

  rig.run("globalThis.clock = 100000; Date.now = () => clock;");
  rig.run("readSlots()");
  toPlugin.length = 0;

  return {
    rig,
    live,
    requests,
    advance: (ms) => rig.run(`clock += ${ms}`),
    log: () => JSON.parse(String(rig.run("JSON.stringify(followLog)"))),
    toPlugin,
    plugin,
    sentTo: (box) =>
      rig.sent.filter(([name]) => name === box).map(([, ...args]) => args),
  };
}

/**
 * Answers the wrapper's reads and writes of the device's own params.
 * @param live - The state to answer from and record in
 * @returns The LiveAPI class
 */
function liveApi(live: FakeLive): new (path?: unknown) => object {
  return class {
    id = "1";
    constructor(public path?: unknown) {
      live.objects.add(this);
    }

    goto(path: string): void {
      this.path = path;
    }

    get unquotedpath(): string {
      return live.devicePath;
    }

    getcount(): number {
      if (live.failCount) {
        throw new Error("no count");
      }

      return live.params.length;
    }

    get(prop: string): unknown[] {
      const n = this.param();

      if (n == null) {
        return ["Plug"];
      }

      return prop === "name" ? [live.params[n]] : [live.automation[n] ?? 0];
    }

    set(_prop: string, value: unknown): void {
      if (live.failSet) {
        throw new Error("set failed");
      }

      live.sets.push([this.param() as number, value]);
    }

    call(method: string): void {
      live.calls.push(`${String(this.path)} ${method}`);
    }

    private param(): number | undefined {
      const match = /parameters (\d+)$/.exec(String(this.path));

      return match == null ? undefined : Number(match[1]);
    }
  };
}

/**
 * An XMLHttpRequest a test answers, or never does.
 * @param requests - Where each request goes once sent
 * @returns The XMLHttpRequest class
 */
function xhr(requests: FakeRequest[]): new () => object {
  return class {
    readyState = 0;
    status = 0;
    responseText = "";
    onreadystatechange: (() => void) | null = null;
    private url = "";
    private method = "";

    open(method: string, url: string): void {
      this.method = method;
      this.url = url;
    }

    send(body: string): void {
      requests.push({
        method: this.method,
        url: this.url,
        port: Number(/:(\d+)\//.exec(this.url)?.[1]),
        body: JSON.parse(body),
        answer: (status, text = "") => {
          this.readyState = 4;
          this.status = status;
          this.responseText = text;
          this.onreadystatechange?.();
        },
        progress: () => {
          this.readyState = 2;
          this.onreadystatechange?.();
        },
      });
    }
  };
}
