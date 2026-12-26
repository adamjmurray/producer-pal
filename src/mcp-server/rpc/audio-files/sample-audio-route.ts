// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { constants } from "node:fs";
import { access, open, stat } from "node:fs/promises";
import { extname } from "node:path";
import {
  SAMPLE_AUDIO_HEADER_TIMEOUT_MS,
  SAMPLE_AUDIO_LIMIT_BYTES,
  SAMPLE_AUDIO_LIMIT_MB,
  SAMPLE_AUDIO_ROUTE,
  type SampleAudioCheckArgs,
  type SampleAudioCheckResult,
} from "#src/shared/max/contracts/sample-audio-contract.ts";
import { registerNodeRoute } from "../node-request-protocol.ts";
import { ABLETON_AIFF_PROBLEM, isAbletonAiff } from "./aiff/ableton-aiff.ts";
import { AIFF_MIME_TYPE, audioMimeType } from "./audio-mime-type.ts";
import { unlessAborted } from "./unless-aborted.ts";

const BYTES_PER_MB = 1_000_000;

/**
 * Register the route V8 asks before it says a clip's file is attached. The
 * bytes are read later, when the result comes back (attach-sample-audio.ts).
 */
export function registerSampleAudioRoute(): void {
  registerNodeRoute(SAMPLE_AUDIO_ROUTE, (args) =>
    checkSampleAudio(args as SampleAudioCheckArgs),
  );
}

/**
 * Check each file in order. One that would pass the call's limit is left out,
 * and a later, smaller one can still fit.
 * @param args - The files to check
 * @param args.files - Absolute paths, in result order
 * @returns Why each file can't be attached, or null when it can
 */
async function checkSampleAudio({
  files,
}: SampleAudioCheckArgs): Promise<SampleAudioCheckResult> {
  const problems: Array<string | null> = [];
  const headerLimit = AbortSignal.timeout(SAMPLE_AUDIO_HEADER_TIMEOUT_MS);
  let total = 0;

  for (const file of files) {
    const size = await attachableSize(file, headerLimit);

    if (typeof size === "string") {
      problems.push(size);
    } else if (total + size > SAMPLE_AUDIO_LIMIT_BYTES) {
      problems.push(overLimit(size));
    } else {
      total += size;
      problems.push(null);
    }
  }

  return { problems };
}

/**
 * @param file - Absolute path
 * @param headerLimit - Aborts when there's no more time to read headers
 * @returns The file's size in bytes, or why it can't be attached
 */
async function attachableSize(
  file: string,
  headerLimit: AbortSignal,
): Promise<number | string> {
  const mimeType = audioMimeType(file);

  if (mimeType == null) {
    return `unsupported file type "${extname(file)}"`;
  }

  try {
    const stats = await stat(file);

    if (!stats.isFile()) {
      return "can't read the file";
    }

    await access(file, constants.R_OK);

    // Reading can stall, or download an online-only file, so read no more than
    // it takes: never a file that can't be sent anyway.
    const mayBeAble =
      mimeType === AIFF_MIME_TYPE && stats.size <= SAMPLE_AUDIO_LIMIT_BYTES;

    return mayBeAble && (await isAbletonAiffFile(file, headerLimit))
      ? ABLETON_AIFF_PROBLEM
      : stats.size;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === "ENOENT"
      ? "file not found"
      : "can't read the file";
  }
}

/**
 * @param file - Absolute path; rejects when it can't be read
 * @param limit - Aborts when there's no more time to read
 * @returns Whether it is AIFF in Ableton's own encoding. False when time runs
 * out: the file is checked again when it is read to be sent.
 */
async function isAbletonAiffFile(
  file: string,
  limit: AbortSignal,
): Promise<boolean> {
  try {
    return await unlessAborted(readIsAbletonAiff(file, limit), limit);
  } catch (error) {
    if (limit.aborted) {
      return false;
    }

    throw error;
  }
}

/**
 * @param file - Absolute path
 * @param limit - Stops it between reads, so an abandoned one closes its file
 * @returns Whether it is AIFF in Ableton's own encoding
 */
async function readIsAbletonAiff(
  file: string,
  limit: AbortSignal,
): Promise<boolean> {
  limit.throwIfAborted();

  const handle = await open(file);

  try {
    return await isAbletonAiff(async (position, length) => {
      limit.throwIfAborted();

      const { buffer, bytesRead } = await handle.read({
        buffer: Buffer.alloc(length),
        position,
      });

      return buffer.subarray(0, bytesRead);
    });
  } finally {
    await handle.close();
  }
}

/**
 * @param size - The file's size in bytes
 * @returns What its clip's entry says
 */
function overLimit(size: number): string {
  // Rounded up, so a file just over the limit never reads as equal to it.
  const mb = Math.ceil((size / BYTES_PER_MB) * 10) / 10;
  const limit = `${SAMPLE_AUDIO_LIMIT_MB} MB limit per call`;

  return size > SAMPLE_AUDIO_LIMIT_BYTES
    ? `the file is ${mb} MB, over the ${limit}`
    : `its ${mb} MB would pass the ${limit}; read this clip in another call`;
}
