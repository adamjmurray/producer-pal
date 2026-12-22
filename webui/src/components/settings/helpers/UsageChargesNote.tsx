// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { AI_COSTS_DOCS_URL } from "#webui/lib/config";
import { type Provider } from "#webui/types/settings";

interface UsageChargesNoteProps {
  provider: Provider;
}

/**
 * A note under the API key field that the provider may charge for usage.
 * @param props - Component props
 * @param props.provider - Current provider
 * @returns Note element, or null for Unsloth, which has a key but runs locally
 */
export function UsageChargesNote({ provider }: UsageChargesNoteProps) {
  if (provider === "unsloth") {
    return null;
  }

  return (
    <p
      className="mt-1 text-xs text-zinc-500 dark:text-zinc-300"
      data-testid="usage-charges-note"
    >
      Your provider may charge for usage, including mistakes and results you
      don't use.{" "}
      <a
        href={AI_COSTS_DOCS_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="text-blue-600 hover:underline dark:text-blue-400"
      >
        About AI costs
      </a>
    </p>
  );
}
