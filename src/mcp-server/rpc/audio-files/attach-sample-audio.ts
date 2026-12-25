// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { createReadStream } from "node:fs";
import {
  SAMPLE_AUDIO_LIMIT_BYTES,
  SAMPLE_AUDIO_LIMIT_MB,
  SAMPLE_AUDIO_READ_TIMEOUT_MS,
} from "#src/shared/max/contracts/sample-audio-contract.ts";
import { WARNING_PREFIX } from "#src/shared/mcp-responses.ts";
import {
  type McpResponse,
  type McpResponseContent,
} from "../../max-api-adapter.ts";
import { audioMimeType } from "./audio-mime-type.ts";

/**
 * Append the audio files V8 listed on the response as MCP audio blocks, bytes
 * untouched and in result order, and drop the list so no client sees it. A file
 * that can't be sent after all gets a warning in its place, so the rest of the
 * result still reaches the client.
 * @param response - V8's response, changed in place
 * @param requestSignal - Aborts when the caller goes away
 * @returns The same response
 */
export async function attachSampleAudio(
  response: McpResponse,
  requestSignal?: AbortSignal,
): Promise<McpResponse> {
  const files = response.audioFiles ?? [];

  delete response.audioFiles;

  if (files.length === 0) {
    return response;
  }

  const timeLimit = AbortSignal.timeout(SAMPLE_AUDIO_READ_TIMEOUT_MS);
  const signal =
    requestSignal == null
      ? timeLimit
      : AbortSignal.any([timeLimit, requestSignal]);
  let bytesLeft = SAMPLE_AUDIO_LIMIT_BYTES;

  for (const file of files) {
    const audio = await readAudio(file, bytesLeft, signal);

    if ("problem" in audio) {
      response.content.push({
        type: "text",
        text: `${WARNING_PREFIX}sample-audio not attached: ${audio.problem}`,
      });
    } else {
      bytesLeft -= audio.bytes.length;
      response.content.push(audioBlock(audio));
    }
  }

  return response;
}

interface AudioBytes {
  bytes: Buffer;
  mimeType: string;
}

/**
 * Read one file, checking it again: it may have changed since the route did.
 * @param file - Absolute path
 * @param maxBytes - What is left of the call's size limit
 * @param signal - Aborts when there's no more time to read
 * @returns The file's bytes and type, or why it can't be sent
 */
async function readAudio(
  file: string,
  maxBytes: number,
  signal: AbortSignal,
): Promise<AudioBytes | { problem: string }> {
  const mimeType = audioMimeType(file);

  if (mimeType == null) {
    return { problem: `unsupported file type: ${file}` };
  }

  try {
    const bytes = await unlessAborted(readUpTo(file, maxBytes, signal), signal);

    return bytes == null
      ? {
          problem: `over the ${SAMPLE_AUDIO_LIMIT_MB} MB limit per call: ${file}`,
        }
      : { bytes, mimeType };
  } catch {
    return {
      problem: signal.aborted
        ? `ran out of time reading ${file}`
        : `can't read ${file}`,
    };
  }
}

/**
 * @param file - Absolute path
 * @param maxBytes - The most bytes to accept
 * @param signal - Stops the read
 * @returns The file's bytes, or null when it holds more than `maxBytes`
 */
async function readUpTo(
  file: string,
  maxBytes: number,
  signal: AbortSignal,
): Promise<Buffer | null> {
  // A stream given an aborted signal still opens the file, and never closes it.
  signal.throwIfAborted();

  const chunks: Buffer[] = [];
  let size = 0;

  for await (const chunk of createReadStream(file, { signal })) {
    size += (chunk as Buffer).length;

    if (size > maxBytes) {
      return null;
    }

    chunks.push(chunk as Buffer);
  }

  return Buffer.concat(chunks);
}

/**
 * Stop waiting once the signal aborts. Aborting the stream isn't enough: a read
 * stuck in the OS, as on a network drive that dropped off, never settles.
 * @param work - What to wait for
 * @param signal - Ends the wait
 * @returns The work's result; rejects when the signal aborts first
 */
function unlessAborted<T>(work: Promise<T>, signal: AbortSignal): Promise<T> {
  return new Promise((resolve, reject) => {
    const abort = (): void => reject(new Error("aborted"));

    signal.addEventListener("abort", abort, { once: true });
    work
      .then(resolve, reject)
      .finally(() => signal.removeEventListener("abort", abort));
  });
}

/**
 * @param audio - The file to send
 * @param audio.bytes - Its bytes
 * @param audio.mimeType - Its type
 * @returns The MCP audio block
 */
function audioBlock({ bytes, mimeType }: AudioBytes): McpResponseContent {
  // Cast: every reader of `text` runs on text-only results (REST refuses
  // sample-audio), and only the MCP SDK sees this block.
  return {
    type: "audio",
    data: bytes.toString("base64"),
    mimeType,
  } as unknown as McpResponseContent;
}
