// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { requestNode } from "#src/live-api-adapter/protocols/node-request-v8-protocol.ts";
import { REQUEST_TIMEOUT_MS } from "#src/live-api-adapter/protocols/request-channel.ts";
import {
  ABLETON_AIFF_NOT_DECODED,
  SAMPLE_AUDIO_ROUTE,
  type SampleAudioCheckResult,
  type SampleAudioDecode,
} from "#src/shared/max/contracts/sample-audio-contract.ts";
import { isDeadlineExceeded } from "#src/shared/max/v8-request-deadline.ts";
import { REQUEST_OUT_OF_TIME } from "#src/tools/shared/validation/lists/named-targets.ts";
import { type ReadClipResult } from "../read-clip.ts";
import { decodeEncryptedAiff } from "./encrypted-aiff-decoding.ts";

/**
 * Say on each clip's entry whether its source file is attached, or why not.
 * Node decides, since only it can see the files. Ableton's encrypted AIFFs are
 * decoded here, since only Live can, and go as the WAV that makes.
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
    let problem =
      problems == null ? `${response.error}` : (problems[i] ?? null);

    if (problem == null && decode != null) {
      problem = decodeProblem(file, decode, deadline);
    }

    if (problem == null) {
      attached.push(decode?.tempFile ?? file);
    }

    for (const entry of clips) {
      entry.sampleAudio =
        problem == null
          ? attachedNote(entry, clips[0] as ReadClipResult, cautions?.[i])
          : notAttached(problem);
    }
  }

  return attached;
}

/**
 * Decode one file, if there is time.
 * @param file - Absolute path of an encrypted AIFF
 * @param decode - Where the WAV goes, and its sample format
 * @param deadline - The request deadline, if any
 * @returns Why there is no WAV, or null when there is one
 */
function decodeProblem(
  file: string,
  decode: SampleAudioDecode,
  deadline?: number | null,
): string | null {
  if (isDeadlineExceeded(deadline ?? null)) {
    return REQUEST_OUT_OF_TIME;
  }

  return decodeEncryptedAiff(file, decode) ? null : ABLETON_AIFF_NOT_DECODED;
}

/**
 * Group the clips by source file, so one they share is checked, counted and
 * sent once. A clip with no file gets its note here.
 * @param entries - The clips the call read, in result order
 * @returns The clips using each file, in result order
 */
function groupByFile(entries: ReadClipResult[]): Map<string, ReadClipResult[]> {
  const clipsByFile = new Map<string, ReadClipResult[]>();

  for (const entry of entries) {
    const file = sourceFile(entry);

    if (file != null) {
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
