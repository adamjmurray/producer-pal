// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { vi } from "vitest";

export type Args = Record<string, unknown>;

export interface FakeTrack {
  id: string;
  path: string;
  name: string;
  isArmed?: boolean;
  playingSlotIndex?: number;
}

export interface FakeOptions {
  transport?: { recordMode?: boolean; isPlaying?: boolean };
  tracks?: FakeTrack[];
  /** autoStop lines: the record call's, then each wait-for-stop's */
  autoStops?: string[];
  /** Override the record call's armed list */
  armed?: Array<{ id: string }>;
  /** The takes on the capture track: where each starts, and how long */
  takes?: Array<{ start?: string; length?: string }>;
  /** Arming these ids again does nothing, as with Live's exclusive arm */
  stayDisarmed?: string[];
  /** The inputs Live offers the capture track */
  inputs?: string[];
  /** The input a routing write lands on, whatever was asked */
  routesTo?: string;
  channels?: string[] | null;
  finalRouting?: Args;
  /** Aborted as the capture track is created, after Live made it */
  abortOnCreate?: AbortController;
  /** Aborted as the record call is made */
  abortOnRecord?: AbortController;
  /**
   * What the Set reads as after a stop. A list is one state per read that
   * asks for `recording`, the last one staying.
   */
  afterStop?: StopState | StopState[];
  /** Error text for a call, or undefined to answer normally */
  fail?: (tool: string, args: Args) => string | undefined;
}

interface StopState {
  recordMode?: boolean;
  isPlaying?: boolean;
}

export interface Logged {
  tool: string;
  args: Args;
  url: string;
}

const POST_MIXER = "Post Mixer";
const CAPTURE = { id: "9", path: "t2" };

/**
 * @param value - An arg
 * @param fallback - What to use when it isn't a string
 * @returns The arg as a string
 */
function text(value: unknown, fallback: string): string {
  return typeof value === "string" ? value : fallback;
}

/**
 * The Set's play and record state, before and after a stop. Like the real
 * tool, a read gets `recordMode` only when it asks for `recording`.
 * @param options - `transport` is the state before a stop, `afterStop` after
 * @returns `stop` to stop it, `read` for what a read with these args gets
 */
function fakeTransport(options: FakeOptions): {
  stop: () => { playing: false };
  read: (args: Args) => StopState;
} {
  const transport = options.transport ?? { recordMode: false };
  let stopStates: StopState[] | undefined;

  return {
    stop: () => {
      stopStates = [options.afterStop ?? { recordMode: false }].flat();

      return { playing: false };
    },
    read: (args) => {
      const asked =
        Array.isArray(args.include) && args.include.includes("recording");
      const after =
        asked && stopStates != null && stopStates.length > 1
          ? stopStates.shift()
          : stopStates?.[0];
      // A stop replaces the whole state: a stopped Set reads no `isPlaying`.
      const { recordMode, ...state } = after ?? transport;

      return asked ? { ...state, recordMode } : state;
    },
  };
}

/**
 * Stand in for Producer Pal's REST API, with just enough of a Live Set to
 * follow the tracks, arm states and start position.
 * @param options - The Set and the answers to give
 * @returns Every call made, in order
 */
export function fakeLive(options: FakeOptions = {}): Logged[] {
  const tracks: FakeTrack[] = (
    options.tracks ?? [
      { id: "1", path: "t0", name: "Bass" },
      { id: "2", path: "t1", name: "Keys", isArmed: true },
    ]
  ).map((t) => ({ ...t }));
  const autoStops = [...(options.autoStops ?? ["stopped at 2|1"])];
  const calls: Logged[] = [];
  let startTime = "3|1";
  let recordedFrom = startTime;
  const inputs = options.inputs ?? ["Bass", "Keys", "Main"];
  let routedFrom: string | undefined;
  const { channels = ["Pre FX", "Post FX", POST_MIXER] } = options;
  const availableInputRoutingChannels = channels?.map((name) => ({ name }));
  let routing: Args = { inputRoutingChannel: { name: POST_MIXER } };

  const updateRouting = (args: Args): void => {
    if (typeof args.inputRoutingType === "string") {
      const sent = args.inputRoutingType.toLowerCase();

      routedFrom =
        options.routesTo ?? inputs.find((name) => name.toLowerCase() === sent);
    }

    if (args.monitoringState != null) {
      routing = {
        inputRoutingChannel: { name: args.inputRoutingChannel ?? POST_MIXER },
        monitoringState: args.monitoringState,
        ...options.finalRouting,
      };
    }
  };

  const takes = (): Array<{ start: string; length: string }> =>
    (options.takes ?? [{}]).map((t) => ({
      start: t.start ?? recordedFrom,
      length: t.length ?? "n4.05/4",
    }));

  const live = fakeTransport(options);

  const playback = (args: Args): unknown => {
    if (args.action === "stop") {
      return live.stop();
    }

    if (args.action === "wait-for-stop" || args.record === true) {
      if (args.record === true) {
        startTime = text(args.startTime, startTime);
        recordedFrom = startTime;
      }

      const armed =
        options.armed ??
        tracks.filter((t) => t.isArmed).map(({ id, path }) => ({ id, path }));

      return { playing: false, armed, autoStop: autoStops.shift() };
    }

    if (args.action === "play-arrangement" && args.endTime === "1|1") {
      throw new Error(
        `endTime 1|1 is not after the start position ${startTime}`,
      );
    }

    if (args.action === "update-arrangement" && args.startTime != null) {
      startTime = text(args.startTime, startTime);
    }

    return {};
  };

  const answer = (tool: string, args: Args): unknown => {
    const idList = typeof args.id === "string" ? args.id.split(",") : [];

    switch (tool) {
      case "ppal-read-live-set":
        return {
          ...live.read(args),
          timeSignature: "4/4",
          tracks: tracks.map((t) => ({ ...t })),
          returnTracks: [],
        };
      case "ppal-create-track":
        tracks.push({ ...CAPTURE, name: String(args.name) });

        return CAPTURE;
      case "ppal-delete":
        for (const id of idList) {
          const index = tracks.findIndex((t) => t.id === id);

          if (index >= 0) {
            tracks.splice(index, 1);
          }
        }

        return {};
      case "ppal-update-track":
        for (const t of tracks.filter((tr) => idList.includes(tr.id))) {
          if (args.arm === true && options.stayDisarmed?.includes(t.id)) {
            continue;
          }

          if (args.arm != null) {
            t.isArmed = args.arm as boolean;
          }
        }

        updateRouting(args);

        return {};
      case "ppal-read-track":
        return {
          availableInputRoutingTypes: inputs.map((name) => ({ name })),
          inputRoutingType: { name: routedFrom ?? "Ext. In" },
          availableInputRoutingChannels,
          ...routing,
          arrangementClips: takes().map((_, i) => ({ id: String(50 + i) })),
        };

      case "ppal-read-clip": {
        const take = takes()[Number(args.id) - 50];

        return {
          path: `t2[${take?.start}]`,
          arrangementLength: take?.length,
          sampleFile: "/rec/Bass.wav",
        };
      }

      default:
        return playback(args);
    }
  };

  stubFetch(answer, options, calls);

  return calls;
}

/**
 * Answer fetch as the REST API does, logging each call.
 * @param answer - The result for a call, or a throw for a refusal
 * @param options - The fake's options
 * @param calls - Where each call is logged
 */
function stubFetch(
  answer: (tool: string, args: Args) => unknown,
  options: FakeOptions,
  calls: Logged[],
): void {
  vi.stubGlobal(
    "fetch",
    (url: string, init: { body: string; signal?: AbortSignal }) => {
      const tool = url.split("/").pop()?.split("?")[0] ?? "";
      const args = JSON.parse(init.body) as Args;

      calls.push({ tool, args, url });
      let body: unknown;

      try {
        const error = options.fail?.(tool, args);

        if (error != null) {
          throw new Error(error);
        }

        body = { result: answer(tool, args), isError: false };
      } catch (err) {
        body = { result: `Error: ${(err as Error).message}`, isError: true };
      }

      const interrupt =
        tool === "ppal-create-track"
          ? options.abortOnCreate
          : args.record === true
            ? options.abortOnRecord
            : undefined;

      if (interrupt != null) {
        interrupt.abort();

        return Promise.reject(new Error("This operation was aborted"));
      }

      return Promise.resolve({ ok: true, json: () => Promise.resolve(body) });
    },
  );
}

/**
 * @param calls - Logged calls
 * @returns Each call as `tool` or `tool action`
 */
export function steps(calls: Logged[]): string[] {
  return calls.map(({ tool, args }) =>
    typeof args.action === "string" ? `${tool} ${args.action}` : tool,
  );
}

/**
 * @param calls - Logged calls
 * @param tool - Tool name
 * @returns The args of every call to that tool
 */
export function argsOf(calls: Logged[], tool: string): Args[] {
  return calls.filter((c) => c.tool === tool).map((c) => c.args);
}
