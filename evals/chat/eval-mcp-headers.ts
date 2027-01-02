// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { SAMPLE_AUDIO_HEADER } from "#src/shared/config.ts";

/**
 * Headers sent on every connection a model uses in an eval. Without them the
 * user's saved sample-audio setting would change ppal-read-clip's schema, and
 * scores wouldn't compare across machines.
 *
 * @param sampleAudio - Whether the scenario turns sample audio on
 * @returns The headers
 */
export function evalMcpHeaders(sampleAudio = false): Record<string, string> {
  return { [SAMPLE_AUDIO_HEADER]: String(sampleAudio) };
}

/**
 * {@link evalMcpHeaders} as a TOML inline table, for a CLI's config.
 *
 * @param sampleAudio - Whether the scenario turns sample audio on
 * @returns The TOML text
 */
export function evalMcpHeadersToml(sampleAudio?: boolean): string {
  const pairs = Object.entries(evalMcpHeaders(sampleAudio)).map(
    ([name, value]) => `"${name}" = "${value}"`,
  );

  return `{ ${pairs.join(", ")} }`;
}
