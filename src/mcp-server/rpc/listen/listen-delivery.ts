// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import {
  SAMPLE_AUDIO_LIMIT_BYTES,
  SAMPLE_AUDIO_LIMIT_MB,
  SAMPLE_AUDIO_READ_TIMEOUT_MS,
} from "#src/shared/max/contracts/sample-audio-contract.ts";
import { formatSuccessResponse } from "#src/shared/mcp-responses.ts";
import { type McpResponse } from "../../max-api-adapter.ts";
import { audioBlock } from "../audio-files/attach-sample-audio.ts";
import { previewCaptureAudio } from "../audio-files/capture/capture-audio.ts";
import { type ListenArgs, type Take } from "./listen-types.ts";

/**
 * @param takes - Native WAVs in request order
 * @param args - Output settings and optional retrieval window
 * @param metadata - Session and playback details
 * @param deadline - Request deadline in Unix milliseconds
 * @returns Text followed by every requested WAV or none
 */
export function listenDelivery(
  takes: Take[],
  args: ListenArgs,
  metadata: Record<string, unknown>,
  deadline = Infinity,
): McpResponse {
  const compare = args.action === "compare";
  const retrieve = args.action === "retrieve";
  const start = retrieve ? seconds(args.start) : undefined;
  const length = retrieve ? seconds(args.length) : undefined;
  const originals = takes.map((take) => take.info);

  const result = (infos: object[]) => {
    if (compare) {
      return { ...metadata, a: infos[0], b: infos[1] };
    }

    return infos.length === 1
      ? { ...metadata, ...infos[0] }
      : { ...metadata, captures: infos };
  };

  if (args.output === "metadata") {
    return formatSuccessResponse(result(originals));
  }

  const budget = Math.min(SAMPLE_AUDIO_READ_TIMEOUT_MS, deadline - Date.now());

  if (budget <= 0) {
    return withoutAudio("attachment timed out");
  }

  const attachmentDeadline = performance.now() + budget;
  const blocks = [];
  const delivered = [];
  let bytes = 0;

  function withoutAudio(reason: string): McpResponse {
    return formatSuccessResponse({
      ...result(originals),
      output: "metadata",
      detail: `Audio omitted (${reason}). Use retrieve with each captureId for a shorter excerpt.`,
    });
  }

  for (const { info, wav } of takes) {
    const preview = previewCaptureAudio(
      wav,
      args.quality ?? "standard",
      start,
      length,
    );

    bytes += preview.wav.length;

    if (bytes > SAMPLE_AUDIO_LIMIT_BYTES) {
      return withoutAudio(`over ${SAMPLE_AUDIO_LIMIT_MB} MB total`);
    }

    blocks.push(audioBlock({ bytes: preview.wav, mimeType: "audio/wav" }));

    if (performance.now() >= attachmentDeadline) {
      return withoutAudio("attachment timed out");
    }

    delivered.push({
      ...info,
      audioFrames: preview.frames,
      audioSampleRate: preview.sampleRate,
      ...(start != null && {
        excerptStartSeconds:
          Math.round(start * info.sampleRate) / info.sampleRate,
      }),
      ...(preview.previewWarning != null && {
        previewWarning: preview.previewWarning,
      }),
    });
  }

  const response: McpResponse = formatSuccessResponse(result(delivered));

  response.content.push(...blocks);

  return response;
}

function seconds(value: string | undefined): number | undefined {
  if (value == null) {
    return undefined;
  }

  if (!/^\d+(?:\.\d+)?s$/.test(value)) {
    throw new Error("Use seconds for retrieve, e.g. 0.5s.");
  }

  return Number(value.slice(0, -1));
}
