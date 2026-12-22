// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { requestVoiceToken } from "#webui/hooks/voice/helpers/voice-token-request";

/** What the browser needs to open a Live connection. */
export interface GeminiVoiceCredential {
  /** The apiKey to pass to GoogleGenAI — a raw key (passthrough) or, once the
   * route mints them, an ephemeral token. */
  value: string;
  /** Ephemeral tokens are only valid on the v1alpha API; a raw key is not. The
   * hook sets httpOptions.apiVersion accordingly. */
  ephemeral: boolean;
}

/**
 * Fetch a Gemini Live credential from the backend proxy. Mirrors the OpenAI
 * /voice-token flow: the browser sends its own Gemini key in a header and the
 * server returns what to connect with. The server currently passes the key back
 * (a localhost convenience — the key already lives in this browser for text
 * chat); when it grows ephemeral-token minting it returns `{ ephemeral: true }`
 * and this code path doesn't change beyond honoring that flag.
 *
 * @param tokenUrl - URL of the /gemini-voice-token endpoint
 * @param geminiKey - User's Gemini API key (sent in X-Gemini-Key)
 * @param model - Realtime model id (lets the server scope an ephemeral token)
 * @returns The credential to open the Live connection with
 */
export async function fetchGeminiToken(
  tokenUrl: string,
  geminiKey: string,
  model: string,
): Promise<GeminiVoiceCredential> {
  const { value, ephemeral } = await requestVoiceToken(
    tokenUrl,
    "X-Gemini-Key",
    geminiKey,
    model,
    "Gemini voice",
  );

  return { value, ephemeral: ephemeral === true };
}
