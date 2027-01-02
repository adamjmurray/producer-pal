// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { extname } from "node:path";

export const AIFF_MIME_TYPE = "audio/aiff";
export const FLAC_MIME_TYPE = "audio/flac";

/** The audio file types a Live clip can hold. */
const MIME_TYPES: Record<string, string> = {
  ".wav": "audio/wav",
  ".aif": AIFF_MIME_TYPE,
  ".aiff": AIFF_MIME_TYPE,
  ".aifc": AIFF_MIME_TYPE,
  ".mp3": "audio/mpeg",
  ".flac": FLAC_MIME_TYPE,
  ".ogg": "audio/ogg",
  ".m4a": "audio/mp4",
  ".mp4": "audio/mp4",
  ".aac": "audio/aac",
};

/**
 * @param file - File path
 * @returns Its MIME type by extension, or undefined for an unknown one
 */
export function audioMimeType(file: string): string | undefined {
  return MIME_TYPES[extname(file).toLowerCase()];
}
