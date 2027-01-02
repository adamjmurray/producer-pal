// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { requestNode } from "#src/live-api-adapter/protocols/node-request-v8-protocol.ts";
import { REQUEST_TIMEOUT_MS } from "#src/live-api-adapter/protocols/request-channel.ts";
import {
  ABLETON_AIFF_NOT_DECODED,
  FILE_IN_USE_NOT_READ,
  FLAC_CAUTION,
  SAMPLE_AUDIO_ROUTE,
  type SampleAudioCheckResult,
  type SampleAudioDecode,
} from "#src/shared/max/contracts/sample-audio-contract.ts";
import { isDeadlineExceeded } from "#src/shared/max/v8-request-deadline.ts";
import { REQUEST_OUT_OF_TIME } from "#src/tools/shared/validation/lists/named-targets.ts";
import { type ReadClipResult } from "../read-clip.ts";
import { decodeFlac } from "./flac-decoding.ts";
import { decodeWithLive } from "./live-decoding.ts";

/** The file a clip sends, with any caution about it, or why it sends none. */
type SentFile = { file: string; caution?: string | null } | { problem: string };

/**
 * Say on each clip's entry whether its source file is attached, or why not.
 * Node decides, since only it can see the files. Ableton's encrypted AIFFs,
 * files in use and FLACs are decoded here, by Live and Max, and go as the WAV
 * that makes.
 * @param entries - The clips the call read, in result order
 * @param deadline - The request deadline from ToolContext, if any
 * @returns The files to attach, each once, in result order
 */
export async function attachClipAudio(
  entries: ReadClipResult[],
  deadline?: number | null,
): Promise<string[]> {
  const clipsByFile = groupByFile(entries);

  if (clipsByFile.size === 0) {
    return [];
  }

  const waitMs = Math.min(
    REQUEST_TIMEOUT_MS,
    deadline == null ? REQUEST_TIMEOUT_MS : deadline - Date.now(),
  );

  if (waitMs <= 0) {
    for (const entry of [...clipsByFile.values()].flat()) {
      entry.sampleAudio = notAttached(REQUEST_OUT_OF_TIME);
    }

    return [];
  }

  const response = await requestNode<SampleAudioCheckResult>(
    SAMPLE_AUDIO_ROUTE,
    { files: [...clipsByFile.keys()] },
    waitMs,
  );
  const { problems, cautions, decodes } = response.result ?? {};
  const attached: string[] = [];

  for (const [i, [file, clips]] of [...clipsByFile].entries()) {
    const decode = decodes?.[i];
    const problem =
      problems == null ? `${response.error}` : (problems[i] ?? null);
    let sent: SentFile =
      problem == null ? { file, caution: cautions?.[i] } : { problem };

    if (problem == null && decode != null) {
      sent = decodeFile(file, decode, deadline);
    }

    if ("file" in sent) {
      attached.push(sent.file);
    }

    for (const entry of clips) {
      entry.sampleAudio =
        "file" in sent
          ? attachedNote(entry, clips[0] as ReadClipResult, sent.caution)
          : notAttached(sent.problem);
    }
  }

  return attached;
}

/**
 * Decode one file, if there is time. A FLAC that won't decode goes as stored,
 * since some models can read it. The others can't be sent any other way.
 * @param file - Absolute path
 * @param decode - How to decode it, and where the WAV goes
 * @param deadline - The request deadline, if any
 * @returns What to send
 */
function decodeFile(
  file: string,
  decode: SampleAudioDecode,
  deadline?: number | null,
): SentFile {
  if (isDeadlineExceeded(deadline ?? null)) {
    return { problem: REQUEST_OUT_OF_TIME };
  }

  if (decode.kind === "flac") {
    return decodeFlac(file, decode)
      ? { file: decode.tempFile }
      : { file, caution: FLAC_CAUTION };
  }

  if (decodeWithLive(file, decode)) {
    return { file: decode.tempFile };
  }

  return {
    problem:
      decode.kind === "in-use"
        ? FILE_IN_USE_NOT_READ
        : ABLETON_AIFF_NOT_DECODED,
  };
}

/**
 * Group the clips by source file, so one they share is checked, counted and
 * sent once. A clip with no file to send gets its note here.
 * @param entries - The clips the call read, in result order
 * @returns The clips using each file, in result order
 */
function groupByFile(entries: ReadClipResult[]): Map<string, ReadClipResult[]> {
  const clipsByFile = new Map<string, ReadClipResult[]>();

  for (const entry of entries) {
    const file = sourceFile(entry);

    if (entry.type === "audio" && entry.recording) {
      // Live writes the file's header when the take ends: until then, no player
      // can open it.
      entry.sampleAudio = notAttached("the clip is still recording");
    } else if (file != null) {
      clipsByFile.set(file, [...(clipsByFile.get(file) ?? []), entry]);
    } else if (entry.type === "audio") {
      entry.sampleAudio = notAttached("the clip has no file");
    } else {
      entry.sampleAudio = notAttached("not an audio clip");
    }
  }

  return clipsByFile;
}

/**
 * @param entry - One clip the call read
 * @returns The path of its audio file, or null when it has none
 */
function sourceFile(entry: ReadClipResult): string | null {
  if (entry.type !== "audio" || entry.id == null) {
    return null;
  }

  const file = LiveAPI.from(entry.id).getProperty("file_path") as string | null;

  return file === "" ? null : file;
}

/**
 * @param entry - A clip whose file is sent
 * @param first - The first clip using that file
 * @param caution - What to say about the file, if anything
 * @returns The note for the clip's entry
 */
function attachedNote(
  entry: ReadClipResult,
  first: ReadClipResult,
  caution?: string | null,
): string {
  if (entry !== first) {
    return `attached: same file as clip ${first.id}`;
  }

  return caution == null ? "attached" : `attached: ${caution}`;
}

/**
 * @param reason - Why the file isn't attached
 * @returns The note for the clip's entry
 */
function notAttached(reason: string): string {
  return `not attached: ${reason}`;
}
