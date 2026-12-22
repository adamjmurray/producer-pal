// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { OPENAI_REALTIME_MODEL } from "#webui/lib/constants/models";
import { requestVoiceToken } from "#webui/hooks/voice/helpers/voice-token-request";

/**
 * Fetch an ephemeral `ek_...` token from the backend proxy.
 * @param voiceTokenUrl - URL of the /voice-token endpoint
 * @param openAiKey - User's OpenAI API key (sent in X-OpenAI-Key header)
 * @param model - Realtime model id to mint for (default OPENAI_REALTIME_MODEL)
 * @returns The ephemeral client secret value
 */
export async function fetchEphemeralToken(
  voiceTokenUrl: string,
  openAiKey: string,
  model: string = OPENAI_REALTIME_MODEL,
): Promise<string> {
  const { value } = await requestVoiceToken(
    voiceTokenUrl,
    "X-OpenAI-Key",
    openAiKey,
    model,
    "Voice",
  );

  return value;
}
