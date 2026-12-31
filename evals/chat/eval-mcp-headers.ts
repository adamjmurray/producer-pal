// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { SAMPLE_AUDIO_HEADER } from "#src/shared/config.ts";

/**
 * Headers sent on every connection a model uses in an eval. Without them the
 * user's saved sample-audio setting would change ppal-read-clip's schema, and
 * scores wouldn't compare across machines.
 */
export const EVAL_MCP_HEADERS = { [SAMPLE_AUDIO_HEADER]: "false" };

/** @returns {@link EVAL_MCP_HEADERS} as a TOML inline table, for a CLI's config */
export function evalMcpHeadersToml(): string {
  const pairs = Object.entries(EVAL_MCP_HEADERS).map(
    ([name, value]) => `"${name}" = "${value}"`,
  );

  return `{ ${pairs.join(", ")} }`;
}
