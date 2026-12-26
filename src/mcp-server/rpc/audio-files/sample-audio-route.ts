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
import { isUncompressedAifc } from "./aiff/aiff-to-wav.ts";
import {
  ABLETON_AIFF_PROBLEM,
  ABLETON_COMPRESSION,
  readAifcCompression,
} from "./aiff/read-aifc-compression.ts";
import { AIFF_MIME_TYPE, audioMimeType } from "./audio-mime-type.ts";
import { unlessAborted } from "./unless-aborted.ts";

const BYTES_PER_MB = 1_000_000;

/** Types sent with a caution: GPT-6.3 Astra didn't understand them. */
const CAUTIONED_TYPES = new Map([
  ["audio/flac", "FLAC"],
  ["audio/aac", "raw AAC"],
]);

type FileCheck = { problem: string } | { size: number; caution: string | null };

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
 * @returns Why each file can't be attached, and a caution for some that can
 */
async function checkSampleAudio({
  files,
}: SampleAudioCheckArgs): Promise<SampleAudioCheckResult> {
  const result: SampleAudioCheckResult = { problems: [], cautions: [] };
  const headerLimit = AbortSignal.timeout(SAMPLE_AUDIO_HEADER_TIMEOUT_MS);
  let total = 0;

  for (const file of files) {
    const checked = await checkFile(file, headerLimit);
    let problem: string | null = null;
    let caution: string | null = null;

    if ("problem" in checked) {
      problem = checked.problem;
    } else if (total + checked.size > SAMPLE_AUDIO_LIMIT_BYTES) {
      problem = overLimit(checked.size);
    } else {
      total += checked.size;
      caution = checked.caution;
    }

    result.problems.push(problem);
    result.cautions.push(caution);
  }

  return result;
}

/**
 * @param file - Absolute path
 * @param headerLimit - Aborts when there's no more time to read headers
 * @returns Its size in bytes and any caution, or why it can't be attached
 */
async function checkFile(
  file: string,
  headerLimit: AbortSignal,
): Promise<FileCheck> {
  const mimeType = audioMimeType(file);

  if (mimeType == null) {
    return { problem: `unsupported file type "${extname(file)}"` };
  }

  try {
    const stats = await stat(file);

    if (!stats.isFile()) {
      return { problem: "can't read the file" };
    }

    await access(file, constants.R_OK);

    let format = CAUTIONED_TYPES.get(mimeType);

    // Reading can stall, or download an online-only file, so read no more than
    // it takes: never a file that can't be sent anyway.
    if (mimeType === AIFF_MIME_TYPE && stats.size <= SAMPLE_AUDIO_LIMIT_BYTES) {
      const compression = await compressionInTime(file, headerLimit);

      if (compression === ABLETON_COMPRESSION) {
        return { problem: ABLETON_AIFF_PROBLEM };
      }

      if (compression != null && !isUncompressedAifc(compression)) {
        format = "compressed AIFF";
      }
    }

    return {
      size: stats.size,
      caution:
        format == null
          ? null
          : `${format}, which your model may not be able to read`,
    };
  } catch (error) {
    return {
      problem:
        (error as NodeJS.ErrnoException).code === "ENOENT"
          ? "file not found"
          : "can't read the file",
    };
  }
}

/**
 * @param file - Absolute path; rejects when it can't be read
 * @param limit - Aborts when there's no more time to read
 * @returns Its AIFC compression type. Null when it has none or time runs out:
 * the file is checked again when it is read to be sent.
 */
async function compressionInTime(
  file: string,
  limit: AbortSignal,
): Promise<string | null> {
  try {
    return await unlessAborted(compressionOf(file, limit), limit);
  } catch (error) {
    if (limit.aborted) {
      return null;
    }

    throw error;
  }
}

/**
 * @param file - Absolute path
 * @param limit - Stops it between reads, so an abandoned one closes its file
 * @returns Its AIFC compression type, or null
 */
async function compressionOf(
  file: string,
  limit: AbortSignal,
): Promise<string | null> {
  limit.throwIfAborted();

  const handle = await open(file);

  try {
    return await readAifcCompression(async (position, length) => {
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
