// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import {
  requestPluginHost,
  type PluginHostResponse,
  NO_ANSWER,
} from "#src/live-api-adapter/protocols/plugin-host-v8-protocol.ts";
import { DEFAULT_MCP_TIMEOUT_MS } from "#src/shared/config.ts";
import { errorMessage } from "#src/shared/error-message.ts";
import { loopBudgetMs } from "#src/tools/clip/helpers/loop-deadline.ts";
import { runWrite } from "#src/tools/shared/write-pipeline/write-pipeline.ts";
import {
  type Call,
  type WriteSpec,
} from "#src/tools/shared/write-pipeline/write-pipeline-types.ts";
import {
  captureDeviceId,
  listenSources,
  type ListenSource,
  type SourceArgs,
} from "./helpers/listen-sources.ts";

interface Take extends SourceArgs {
  action: "capture";
  owner: string;
  setId?: string;
  wavPath: string;
  bar: number;
  beat: number;
  bars: number;
  lengthQ: number;
  preBars: number;
  preQ: number;
  preSec: number;
  tail: number;
  idleMs: number;
}

type ListenArgs =
  | Take
  | { action: "status" | "cancel" | "end"; owner: string; setId?: string };

interface Run {
  args: ListenArgs;
  result?: PluginHostResponse;
}

interface Checked {
  run: Run;
  sources: ListenSource[];
  deviceId: string;
  deadline: number;
  setId?: string;
  sampleRate?: number;
  inputs: object[];
}

/**
 * Handle one internal request from Node, including one whole simultaneous take.
 * @param args - Device action and session owner, with a private destination for a take
 * @param ctx - Request budget
 * @returns Device reply with Producer Pal ids on the recorded inputs
 */
export async function listen(
  args: ListenArgs,
  ctx: Partial<ToolContext> = {},
): Promise<PluginHostResponse> {
  const run: Run = { args };
  const entries = await runWrite(LISTEN_WRITE, run, ctx);
  const result = run.result as PluginHostResponse;

  return args.action === "capture"
    ? { ...result, inputs: Array.isArray(entries) ? entries : [entries] }
    : result;
}

const LISTEN_WRITE: WriteSpec<Run, Run, ListenSource, Checked, object> = {
  tool: "ppal-listen",
  words: { rerun: "take" },
  parse: (run) => {
    const { owner, action } = run.args;

    if (!owner || !["capture", "status", "cancel", "end"].includes(action)) {
      throw new Error("Invalid capture request");
    }

    return run;
  },
  targets: ({ args }) => (args.action === "capture" ? listenSources(args) : []),
  check: async (run, targets, { ctx }) => {
    const { args } = run;
    const deadline =
      ctx.deadline ??
      Date.now() + loopBudgetMs(ctx.timeoutMs ?? DEFAULT_MCP_TIMEOUT_MS);
    const checked: Checked = {
      run,
      deadline,
      deviceId: captureDeviceId(),
      setId: args.setId,
      sources: targets.map(({ data }) => data as ListenSource),
      inputs: [],
    };

    if (
      args.action === "capture" ||
      args.action === "status" ||
      args.setId == null
    ) {
      const status = await ask(checked, { action: "status" });

      if (args.action === "status") {
        run.result = status;

        return checked;
      }

      if (
        typeof status.setId !== "string" ||
        !status.setId ||
        (args.setId != null && args.setId !== status.setId)
      ) {
        throw new Error("The Live Set or capture device changed");
      }

      checked.setId = status.setId;

      if (args.action === "capture") {
        checkTransport(args, status, deadline);
        checked.sampleRate = Number(status.sampleRate);
      }
    }

    return checked;
  },
  // Transport and routing are one operation. No source can play on its own.
  before: async (checked, call) => {
    const { run, setId } = checked;
    const { args } = run;

    if (args.action === "status") {
      return;
    }

    run.result =
      args.action === "capture"
        ? await capture(checked, args, call)
        : await ask(checked, { action: args.action, setId });
  },
  write: (_target, { checked, index }) => checked.inputs[index] as object,
  landingsChangeSet: () => false,
};

function checkTransport(
  args: Take,
  status: PluginHostResponse,
  deadline: number,
): void {
  if (status.transport !== false || status.recording !== false) {
    throw new Error("Capture needs stopped transport with recording off");
  }

  if (status.active !== false) {
    throw new Error("Capture device is busy");
  }

  const tempo = Number(status.tempo);
  const width = 4 / Number(status.denominator);
  const bar = width * Number(status.numerator);

  if (!(tempo > 0 && bar > 0 && Number(status.sampleRate) > 0)) {
    throw new Error("Check tempo, meter and sample rate");
  }

  const start = (args.bar - 1) * bar + (args.beat - 1) * width;
  const pre = args.preBars * bar + args.preQ + (args.preSec * tempo) / 60;

  checkDuration(
    ((args.bars * bar + args.lengthQ + Math.min(pre, start)) * 60) / tempo +
      args.tail,
    deadline,
  );
}

function checkDuration(seconds: number, deadline: number): void {
  // The device records another quarter second to confirm the final clock.
  if (!(seconds > 0 && seconds * 1000 + 250 < deadline - Date.now())) {
    throw new Error(
      "Capture won't fit the request deadline. Choose a shorter range.",
    );
  }
}

async function capture(
  checked: Checked,
  args: Take,
  call: Call,
): Promise<PluginHostResponse> {
  const { setId, deadline, sources } = checked;
  const {
    bar,
    beat,
    bars,
    lengthQ,
    preBars,
    preQ,
    preSec,
    tail,
    wavPath,
    idleMs,
  } = args;

  try {
    const arm = await ask(checked, {
      action: "arm",
      setId,
      deadline,
      bar,
      beat,
      bars,
      lengthQ,
      preBars,
      preQ,
      preSec,
      tail,
      wavPath,
      idleMs,
      sources: sources.map(({ path, name, tap }) => ({ path, name, tap })),
    });

    if (arm.ready !== true || typeof arm.armId !== "string" || !arm.armId) {
      throw new Error("Capture didn't arm");
    }

    call.landed("capture armed");

    if (arm.sampleRate !== checked.sampleRate) {
      throw new Error("Capture sample rate changed");
    }

    checked.inputs = checkedInputs(sources, arm.inputs);
    const range = arm.range as Record<string, number> | undefined;

    checkDuration(
      ((Number(range?.end) - Number(range?.from)) * 60) / Number(range?.tempo) +
        Number(range?.tail),
      deadline,
    );
    const start = await ask(checked, {
      action: "start",
      setId,
      armId: arm.armId,
      deadline,
    });

    if (start.complete !== true) {
      throw new Error("Capture did not finish");
    }

    return { ...arm, ...start, setId };
  } catch (error) {
    try {
      const cancel = await ask(checked, { action: "cancel", setId });

      if (cancel.released === false) {
        throw new Error(String(cancel.warnings), { cause: error });
      }
    } catch (cleanup) {
      throw new Error(
        `${errorMessage(error)}. Cleanup failed: ${errorMessage(cleanup)}`,
        { cause: cleanup },
      );
    }

    throw error;
  }
}

function checkedInputs(sources: ListenSource[], inputs: unknown): object[] {
  if (!Array.isArray(inputs) || inputs.length !== sources.length) {
    throw new Error("Missing capture source");
  }

  let pair = 0;

  return sources.map(({ id, name, path, tap }, index) => {
    const input = inputs[index] as Record<string, unknown> | undefined;

    if (
      input?.path !== path ||
      input.trackName !== name ||
      input.tap !== tap ||
      input.pair !== (path === "mt" ? 0 : ++pair)
    ) {
      throw new Error(`Capture source ${path} doesn't match the requested tap`);
    }

    return { ...input, id };
  });
}

async function ask(
  checked: Checked,
  message: { action: string; [key: string]: unknown },
): Promise<PluginHostResponse> {
  const { deviceId, deadline, run } = checked;
  const wait = deadline - Date.now();

  if (wait <= 0 && message.action !== "cancel") {
    throw new Error("Capture deadline passed");
  }

  const reply = await requestPluginHost(
    deviceId,
    "capture",
    { ...message, owner: run.args.owner },
    Math.max(1, wait),
  );

  if (!reply.success) {
    if (reply.error?.startsWith(NO_ANSWER)) {
      throw new Error("Capture timed out. Check playback and routing.");
    }

    throw new Error(reply.error ?? "Capture device failed");
  }

  return reply;
}
