// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { createReadStream } from "node:fs";
import {
  ABLETON_AIFF_NOT_DECODED,
  SAMPLE_AUDIO_LIMIT_BYTES,
  SAMPLE_AUDIO_LIMIT_MB,
  SAMPLE_AUDIO_READ_TIMEOUT_MS,
} from "#src/shared/max/contracts/sample-audio-contract.ts";
import { WARNING_PREFIX } from "#src/shared/mcp-responses.ts";
import {
  type McpResponse,
  type McpResponseContent,
} from "../../max-api-adapter.ts";
import { aiffToWav } from "./aiff/aiff-to-wav.ts";
import {
  ABLETON_AIFF_PROBLEM,
  ABLETON_COMPRESSION,
  readAifcFormat,
} from "./aiff/read-aifc-format.ts";
import { audioMimeType } from "./audio-mime-type.ts";
import {
  decodedKind,
  deleteDecodedWavs,
} from "./decoded-wavs/decoded-wav-files.ts";
import { unlessAborted } from "./unless-aborted.ts";

/** What a warning calls a decoded WAV: its temp path would mean nothing. */
const DECODED_NAMES = {
  "encrypted-aiff": "an encrypted AIFF that Live decoded",
  "in-use": "a file in use that Live decoded",
  flac: "a FLAC that Max decoded",
};

/**
 * Append the audio files V8 listed on the response as MCP audio blocks, in
 * result order, and drop the list so no client sees it. Files go as stored,
 * except uncompressed AIFF, which goes as WAV: some models that hear WAV can't
 * hear AIFF. A file that can't be sent after all gets a warning in its place, so
 * the rest of the result still reaches the client. A WAV decoded for this
 * call is deleted, sent or not.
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

  try {
    await attachFiles(files, response, requestSignal);
  } finally {
    await deleteDecodedWavs(files);
  }

  return response;
}

/**
 * @param files - The files to attach, in result order
 * @param response - The response they are appended to
 * @param requestSignal - Aborts when the caller goes away
 */
async function attachFiles(
  files: string[],
  response: McpResponse,
  requestSignal?: AbortSignal,
): Promise<void> {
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
 * @returns The bytes to send and their type, or why it can't be sent
 */
async function readAudio(
  file: string,
  maxBytes: number,
  signal: AbortSignal,
): Promise<AudioBytes | { problem: string }> {
  const mimeType = audioMimeType(file);
  const name = nameFor(file);

  if (mimeType == null) {
    return { problem: `unsupported file type: ${file}` };
  }

  try {
    const bytes = await unlessAborted(readUpTo(file, maxBytes, signal), signal);

    if (bytes == null) {
      return {
        problem: `over the ${SAMPLE_AUDIO_LIMIT_MB} MB limit per call: ${name}`,
      };
    }

    const aifc = await readAifcFormat(async (position, length) =>
      bytes.subarray(position, position + length),
    );

    if (aifc?.compression === ABLETON_COMPRESSION) {
      return { problem: `${ABLETON_AIFF_PROBLEM}: ${file}` };
    }

    const wav = aiffToWav(bytes);

    return wav == null
      ? { bytes, mimeType }
      : { bytes: wav, mimeType: "audio/wav" };
  } catch {
    if (signal.aborted) {
      return { problem: `ran out of time reading ${name}` };
    }

    return {
      problem:
        decodedKind(file) === "encrypted-aiff"
          ? ABLETON_AIFF_NOT_DECODED
          : `can't read ${name}`,
    };
  }
}

/**
 * @param file - Absolute path
 * @returns What a warning calls it
 */
function nameFor(file: string): string {
  const kind = decodedKind(file);

  return kind == null ? file : DECODED_NAMES[kind];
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
