// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { buildWav, WAV_PCM } from "./build-wav.ts";

const SILENCE_WAV = path.join(os.tmpdir(), "ppal-silence.wav");

// Module-level cache - survives across multiple calls in same process
let silenceWavGenerated = false;

/**
 * Returns path to silent WAV, generating it if needed
 * Uses two-level caching:
 * 1. In-memory flag (fastest, survives in same process)
 * 2. Filesystem check (handles hot reload where file already exists)
 * @returns Absolute path to silent WAV file
 */
export function ensureSilenceWav(): string {
  // In-memory check first (zero I/O)
  if (silenceWavGenerated) {
    return SILENCE_WAV;
  }

  // Filesystem check (handles hot reload case)
  if (!fs.existsSync(SILENCE_WAV)) {
    createSilentWav(SILENCE_WAV);
  }

  // Cache for subsequent calls in this process
  silenceWavGenerated = true;

  return SILENCE_WAV;
}

export { SILENCE_WAV };

/**
 * Creates a silent WAV file (0.1 second, 44.1kHz, 16-bit mono)
 * File size: ~8.8KB
 *
 * @param filePath - Path where the WAV file will be created
 */
function createSilentWav(filePath: string): void {
  const bitsPerSample = 16;
  const numSamples = 4410; // 0.1 seconds

  fs.writeFileSync(
    filePath,
    buildWav(
      { formatTag: WAV_PCM, channels: 1, sampleRate: 44100, bitsPerSample },
      Buffer.alloc((numSamples * bitsPerSample) / 8),
    ),
  );
}
