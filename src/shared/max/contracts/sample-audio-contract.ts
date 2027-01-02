// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

/** The V8 → Node route that says which audio files a call may attach. */
export const SAMPLE_AUDIO_ROUTE = "sampleAudio.check";

/** The most file bytes one call attaches, in MB. */
export const SAMPLE_AUDIO_LIMIT_MB = 10;

/** {@link SAMPLE_AUDIO_LIMIT_MB} in bytes. */
export const SAMPLE_AUDIO_LIMIT_BYTES = SAMPLE_AUDIO_LIMIT_MB * 1_000_000;

/**
 * How long Node may spend reading one call's files. V8 aims to answer 4 seconds
 * before the call's timeout, so this keeps the whole call inside it.
 */
export const SAMPLE_AUDIO_READ_TIMEOUT_MS = 4_000;

/**
 * How long the check may spend opening files and reading headers, in all. Far
 * below V8's wait for the check: a stalled file must not cost the others theirs.
 */
export const SAMPLE_AUDIO_HEADER_TIMEOUT_MS = 1_000;

/** Why a file in Ableton's encoding isn't attached when Live gives no audio. */
export const ABLETON_AIFF_NOT_DECODED =
  "Live couldn't decode Ableton's encrypted AIFF";

/** Why a file another handle has locked isn't attached when Live gives no audio. */
export const FILE_IN_USE_NOT_READ =
  "the file is in use, and Live couldn't read it";

const MAY_NOT_READ = "which your model may not be able to read";

/** What a clip's entry says about a FLAC sent as stored. */
export const FLAC_CAUTION = `FLAC, ${MAY_NOT_READ}`;

/** What a clip's entry says about an `.aac` file. */
export const RAW_AAC_CAUTION = `raw AAC, ${MAY_NOT_READ}`;

/** What a clip's entry says about an AIFF that nothing here converts. */
export const COMPRESSED_AIFF_CAUTION = `compressed AIFF, ${MAY_NOT_READ}`;

/** Args of {@link SAMPLE_AUDIO_ROUTE}. */
export interface SampleAudioCheckArgs {
  /** Absolute paths, each listed once, in result order */
  files: string[];
}

/** How V8 turns one file into a WAV. */
export interface SampleAudioDecode {
  /**
   * Why it needs decoding. Only Live can open Ableton's encrypted AIFF, or a
   * file it has locked (a new take on Windows). Max reads FLAC itself
   */
  kind: "encrypted-aiff" | "in-use" | "flac";
  /** Where to write the WAV. V8 lists it, not the source, for attaching */
  tempFile: string;
  /** The WAV's sample format, as `buffer~` names it */
  sampleType: "int16" | "int24";
}

/** Answer of {@link SAMPLE_AUDIO_ROUTE}. */
export interface SampleAudioCheckResult {
  /** Per file: why it can't be attached, or null when it can */
  problems: Array<string | null>;
  /** Per file: what to say about one that is attached, or null for nothing */
  cautions: Array<string | null>;
  /** Per file: how to decode it before attaching it, or null to send it as is */
  decodes: Array<SampleAudioDecode | null>;
}
