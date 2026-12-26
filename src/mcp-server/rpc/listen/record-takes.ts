// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { randomUUID } from "node:crypto";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { errorMessage } from "#src/shared/error-message.ts";
import { SAMPLE_AUDIO_READ_TIMEOUT_MS } from "#src/shared/max/contracts/sample-audio-contract.ts";
import { type McpResponse } from "../../max-api-adapter.ts";
import {
  cutCaptureAudio,
  parseCaptureRange,
} from "../audio-files/capture/capture-audio.ts";
import { ROUTE_IDLE_MS } from "./listen-cache.ts";
import {
  type CallDevice,
  type CaptureSession,
  type Selection,
  type Take,
} from "./listen-types.ts";

interface Input {
  pair: number;
  id: string;
  path: string;
  tap: string;
  trackName: string;
  changed: boolean;
}

interface CaptureReply extends Omit<
  Parameters<typeof cutCaptureAudio>[1],
  "pairs" | "requestedBars" | "offsetFrames"
> {
  setId: string;
  range: Parameters<typeof cutCaptureAudio>[1]["range"] & { tempo: number };
  inputs: Input[];
  complete: boolean;
}

export interface LiveRequest {
  session: CaptureSession;
  deadline: number;
  signal?: AbortSignal;
  call: CallDevice;
  cancel: CallDevice;
}

/**
 * @param request - The device and capture session
 * @param selection - A complete source and range
 * @returns Native stereo recordings sharing the host clock
 */
export async function recordTakes(
  request: LiveRequest,
  selection: Selection,
): Promise<Take[]> {
  const { session, signal } = request;
  const spec = parseCaptureRange(selection);
  const dir = await mkdtemp(join(tmpdir(), "ppal-capture-"));
  const wavPath = join(dir, randomUUID() + ".wav").replaceAll("\\", "/");

  const stop = () => {
    void request
      .cancel(
        "ppal-listen",
        { action: "cancel", owner: session.owner, setId: session.setId },
        { timeoutMs: 3000 },
      )
      .catch(() => undefined);
  };

  try {
    signal?.throwIfAborted();
    signal?.addEventListener("abort", stop, { once: true });
    const { path, id, tap, expectedIds } = selection;
    const response = await callCapture(request, "capture", {
      path,
      id,
      tap,
      expectedIds,
      ...spec,
      bars: Math.ceil(spec.bars),
      wavPath,
      idleMs: ROUTE_IDLE_MS,
    });
    const result = readResult(response) as CaptureReply;

    if (session.setId != null && session.setId !== result.setId) {
      throw new Error("The Live Set or capture device changed");
    }

    session.setId = result.setId;
    signal?.throwIfAborted();
    const raw = await readCapture(wavPath, request);

    return splitTakes(raw, result, selection, spec.bars);
  } catch (error) {
    const message = errorMessage(error);

    throw new Error(
      message.includes(dir)
        ? "Could not read the captured WAV. Check the capture device."
        : message,
      { cause: error },
    );
  } finally {
    signal?.removeEventListener("abort", stop);
    await rm(dir, { recursive: true, force: true });
  }
}

/**
 * @param request - Caller and remaining budget
 * @param action - Internal device operation
 * @param params - Trusted recording options from Node
 * @returns The device response in JSON mode
 */
export async function callCapture(
  request: LiveRequest,
  action: "capture" | "status" | "end",
  params: object = {},
): Promise<McpResponse> {
  const { session, deadline, call, signal } = request;
  const timeoutMs =
    deadline -
    Date.now() -
    (action === "capture" ? SAMPLE_AUDIO_READ_TIMEOUT_MS : 0);

  if (timeoutMs <= 0) {
    throw new Error("Listening timed out. Select a shorter passage.");
  }

  return await call(
    "ppal-listen",
    { ...params, action, owner: session.owner, setId: session.setId },
    { compactOutput: false, timeoutMs, signal },
  );
}

/**
 * @param response - Internal JSON response
 * @returns The device result, or throws its reported failure
 */
export function readResult(response: McpResponse): object {
  const text = response.content[0]?.text;

  if (response.isError || !text) {
    throw new Error(text ?? "Missing capture response");
  }

  return JSON.parse(text) as object;
}

async function readCapture(
  wavPath: string,
  request: LiveRequest,
): Promise<Buffer> {
  const remaining = Math.floor(request.deadline - Date.now());

  if (remaining <= 0) {
    throw new Error("Listening timed out. Select a shorter passage.");
  }

  const limit = AbortSignal.timeout(
    Math.min(remaining, SAMPLE_AUDIO_READ_TIMEOUT_MS),
  );
  const signal =
    request.signal == null ? limit : AbortSignal.any([limit, request.signal]);

  try {
    return await readFile(wavPath, { signal });
  } catch (error) {
    if (limit.aborted) {
      throw new Error("Reading the captured WAV timed out.", { cause: error });
    }

    throw error;
  }
}

function splitTakes(
  raw: Buffer,
  result: CaptureReply,
  selection: Selection,
  requestedBars: number,
): Take[] {
  const { inputs, sampleRate, setId, range } = result;

  if (!result.complete || !setId) {
    throw new Error("Capture did not finish.");
  }

  const calibration = selection.calibration;

  if (
    calibration &&
    (calibration.setId !== setId || calibration.sampleRate !== sampleRate)
  ) {
    throw new Error("Calibration belongs to another Set or sample rate.");
  }

  const offsetFrames = calibration?.offsetFrames ?? 0;
  const cuts = cutCaptureAudio(raw, {
    ...result,
    pairs: inputs.map((x) => x.pair),
    offsetFrames,
    requestedBars,
  });
  const { start, length, preroll, tail } = selection;

  return cuts.map(({ wav, ...cut }, i) => {
    const { id, path, trackName, tap, changed } = inputs[i] as Input;

    return {
      wav,
      info: {
        ...cut,
        captureId: randomUUID(),
        id,
        path,
        trackName,
        tap,
        routingChanged: changed,
        start,
        length,
        preroll,
        tail,
        offsetFrames,
        timingVerified: false,
        sampleRate,
        setId,
        tempo: range.tempo,
        startBeat: range.begin,
        pinned: false,
      },
    };
  });
}
