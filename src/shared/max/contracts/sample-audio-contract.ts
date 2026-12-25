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

/** Args of {@link SAMPLE_AUDIO_ROUTE}. */
export interface SampleAudioCheckArgs {
  /** Absolute paths, each listed once, in result order */
  files: string[];
}

/** Answer of {@link SAMPLE_AUDIO_ROUTE}. */
export interface SampleAudioCheckResult {
  /** Per file: why it can't be attached, or null when it can */
  problems: Array<string | null>;
}
