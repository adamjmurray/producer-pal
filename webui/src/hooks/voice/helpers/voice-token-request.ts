// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { safeJson } from "#webui/hooks/voice/helpers/safe-json";

/**
 * POST the user's provider key to a backend token proxy and read its answer.
 * @param tokenUrl - URL of the token endpoint
 * @param keyHeader - Header that carries the provider key
 * @param apiKey - The user's provider API key
 * @param model - Realtime model id, so the server can scope a token to it
 * @param label - Names the provider in error messages ("Voice", "Gemini voice")
 * @returns The response body, with `value` known to be set
 */
export async function requestVoiceToken(
  tokenUrl: string,
  keyHeader: string,
  apiKey: string,
  model: string,
  label: string,
): Promise<{ value: string; ephemeral?: boolean }> {
  const response = await fetch(tokenUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json", [keyHeader]: apiKey },
    body: JSON.stringify({ model }),
  });

  if (!response.ok) {
    const detail = await safeJson(response);

    throw new Error(
      `${label} token request failed: ${response.status} ${response.statusText}${
        detail ? ` — ${JSON.stringify(detail)}` : ""
      }`,
    );
  }

  const json = (await response.json()) as {
    value?: string;
    ephemeral?: boolean;
  };

  if (!json.value) {
    throw new Error(`${label} token response missing 'value' field`);
  }

  return { value: json.value, ephemeral: json.ephemeral };
}
