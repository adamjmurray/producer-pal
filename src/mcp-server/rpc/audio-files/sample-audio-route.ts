// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { constants } from "node:fs";
import { access, open, stat } from "node:fs/promises";
import { extname } from "node:path";
import {
  COMPRESSED_AIFF_CAUTION,
  FLAC_CAUTION,
  RAW_AAC_CAUTION,
  SAMPLE_AUDIO_HEADER_TIMEOUT_MS,
  SAMPLE_AUDIO_LIMIT_BYTES,
  SAMPLE_AUDIO_LIMIT_MB,
  SAMPLE_AUDIO_ROUTE,
  type SampleAudioCheckArgs,
  type SampleAudioCheckResult,
  type SampleAudioDecode,
} from "#src/shared/max/contracts/sample-audio-contract.ts";
import { registerNodeRoute } from "../node-request-protocol.ts";
import { isUncompressedAifc } from "./aiff/aiff-to-wav.ts";
import { type AiffFormat } from "./aiff/aiff-chunks.ts";
import {
  ABLETON_COMPRESSION,
  readAifcFormat,
} from "./aiff/read-aifc-format.ts";
import {
  AIFF_MIME_TYPE,
  audioMimeType,
  FLAC_MIME_TYPE,
} from "./audio-mime-type.ts";
import {
  deleteOldDecodedWavs,
  newDecodedWav,
} from "./decoded-wavs/decoded-wav-files.ts";
import { type FlacFormat, readFlacFormat } from "./flac/read-flac-format.ts";
import { unlessAborted } from "./unless-aborted.ts";

const BYTES_PER_MB = 1_000_000;

/** Types sent with a caution: GPT-6.3 Astra didn't understand them. */
const CAUTIONED_TYPES = new Map([
  [FLAC_MIME_TYPE, FLAC_CAUTION],
  ["audio/aac", RAW_AAC_CAUTION],
]);

/**
 * The biggest AIFF worth opening. One of Ableton's can shrink to fit when it is
 * decoded: 32-bit samples become 24-bit.
 */
const AIFF_OPEN_LIMIT_BYTES = (SAMPLE_AUDIO_LIMIT_BYTES * 4) / 3;

/**
 * The biggest FLAC worth opening. A bigger one almost always makes a WAV over
 * the limit too, and couldn't be sent as stored if it doesn't decode.
 */
const FLAC_OPEN_LIMIT_BYTES = SAMPLE_AUDIO_LIMIT_BYTES;

/** More channels than this are sent as stored: decoding them is untested. */
const FLAC_MAX_CHANNELS = 2;

/** What `buffer~` writes before the samples: it pads the header with a JUNK chunk. */
const WAV_HEADER_BYTES = 104;

type FileCheck =
  | { problem: string }
  | {
      /** The bytes it will send */
      size: number;
      caution: string | null;
      /** Set when it has to be decoded first */
      decode?: Omit<SampleAudioDecode, "tempFile">;
    };

/** Reads a file's header, given a way to read bytes at a position. */
type HeaderReader<T> = (
  read: (position: number, length: number) => Promise<Buffer>,
) => Promise<T | null>;

/**
 * Register the route V8 asks before it says a clip's file is attached. The
 * bytes are read later, when the result comes back (attach-sample-audio.ts).
 */
export function registerSampleAudioRoute(): void {
  void deleteOldDecodedWavs();
  registerNodeRoute(SAMPLE_AUDIO_ROUTE, (args) =>
    checkSampleAudio(args as SampleAudioCheckArgs),
  );
}

/**
 * Check each file in order. One that would pass the call's limit is left out,
 * and a later, smaller one can still fit.
 * @param args - The files to check
 * @param args.files - Absolute paths, in result order
 * @returns Why each file can't be attached, and for those that can, any caution
 * and how to decode it
 */
async function checkSampleAudio({
  files,
}: SampleAudioCheckArgs): Promise<SampleAudioCheckResult> {
  const result: SampleAudioCheckResult = {
    problems: [],
    cautions: [],
    decodes: [],
  };

  const headerLimit = AbortSignal.timeout(SAMPLE_AUDIO_HEADER_TIMEOUT_MS);
  let total = 0;

  await deleteOldDecodedWavs();

  const checks = await checkFiles(files, headerLimit);

  for (const checked of checks) {
    let problem: string | null = null;
    let caution: string | null = null;
    let decode: SampleAudioDecode | null = null;

    if ("problem" in checked) {
      problem = checked.problem;
    } else if (total + checked.size > SAMPLE_AUDIO_LIMIT_BYTES) {
      problem = overLimit(checked.size);
    } else {
      total += checked.size;
      caution = checked.caution;

      if (checked.decode != null) {
        decode = {
          ...checked.decode,
          tempFile: await newDecodedWav(checked.decode.decoder),
        };
      }
    }

    result.problems.push(problem);
    result.cautions.push(caution);
    result.decodes.push(decode);
  }

  return result;
}

/**
 * Check every file, FLACs last. A FLAC whose header is slow to read must not
 * use up the time an encrypted AIFF needs: without its header that one can't be
 * sent at all, while a FLAC can go as stored.
 * @param files - Absolute paths
 * @param headerLimit - Aborts when there's no more time to read headers
 * @returns Each file's check, in the order given
 */
async function checkFiles(
  files: string[],
  headerLimit: AbortSignal,
): Promise<FileCheck[]> {
  const checks: FileCheck[] = [];

  for (const flacs of [false, true]) {
    for (const [i, file] of files.entries()) {
      if ((audioMimeType(file) === FLAC_MIME_TYPE) === flacs) {
        checks[i] = await checkFile(file, headerLimit);
      }
    }
  }

  return checks;
}

/**
 * @param file - Absolute path
 * @param headerLimit - Aborts when there's no more time to read headers
 * @returns What it will send, or why it can't be attached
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

    let caution = CAUTIONED_TYPES.get(mimeType) ?? null;

    // Reading can stall, or download an online-only file, so read no more than
    // it takes: never a file that can't be sent anyway.
    if (mimeType === AIFF_MIME_TYPE && stats.size <= AIFF_OPEN_LIMIT_BYTES) {
      const aifc = await formatInTime(file, headerLimit, readAifcFormat);

      if (aifc?.compression === ABLETON_COMPRESSION) {
        return checkDecoded(aifc, "live.drop");
      }

      if (aifc != null && !isUncompressedAifc(aifc.compression)) {
        caution = COMPRESSED_AIFF_CAUTION;
      }
    }

    if (mimeType === FLAC_MIME_TYPE && stats.size <= FLAC_OPEN_LIMIT_BYTES) {
      const flac = await formatInTime(file, headerLimit, readFlacFormat);

      if (
        flac != null &&
        flac.frames > 0 &&
        flac.channels <= FLAC_MAX_CHANNELS
      ) {
        const decoded = checkDecoded(flac, "buffer~");

        // One whose WAV is too big for any call still goes as stored. And it
        // is counted at the bigger of the two sizes, since it goes as stored
        // when the decode fails.
        if (decoded.size <= SAMPLE_AUDIO_LIMIT_BYTES) {
          return { ...decoded, size: Math.max(decoded.size, stats.size) };
        }
      }
    }

    return { size: stats.size, caution };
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
 * @param format - What the file's header says about its samples
 * @param decoder - What turns it into a WAV
 * @returns What it will send once it is decoded
 */
function checkDecoded(
  format: AiffFormat | FlacFormat,
  decoder: SampleAudioDecode["decoder"],
): Exclude<FileCheck, { problem: string }> {
  const { channels, frames, bitsPerSample } = format;
  // `buffer~` holds 32-bit floats, so more than 24 bits would gain nothing.
  const sampleType = bitsPerSample <= 16 ? "int16" : "int24";
  const bytesPerSample = sampleType === "int16" ? 2 : 3;

  return {
    size: frames * channels * bytesPerSample + WAV_HEADER_BYTES,
    caution: null,
    decode: { decoder, sampleType },
  };
}

/**
 * @param file - Absolute path; rejects when it can't be read
 * @param limit - Aborts when there's no more time to read
 * @param readHeader - Reads the header of this kind of file
 * @returns What its header says. Null when it has none or time runs out:
 * the file is checked again when it is read to be sent.
 */
async function formatInTime<T>(
  file: string,
  limit: AbortSignal,
  readHeader: HeaderReader<T>,
): Promise<T | null> {
  try {
    return await unlessAborted(formatOf(file, limit, readHeader), limit);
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
 * @param readHeader - Reads the header of this kind of file
 * @returns What its header says, or null
 */
async function formatOf<T>(
  file: string,
  limit: AbortSignal,
  readHeader: HeaderReader<T>,
): Promise<T | null> {
  limit.throwIfAborted();

  const handle = await open(file);

  try {
    return await readHeader(async (position, length) => {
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
