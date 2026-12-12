// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { isPageOnAnotherDevice } from "#webui/utils/mcp-url";

/**
 * On another device, says a device setting applies to this browser only (the
 * device refuses its settings from there). Renders nothing on Live's computer.
 * @returns The note, or null
 */
export function BrowserOnlyNote() {
  if (!isPageOnAnotherDevice()) {
    return null;
  }

  return (
    <p className="text-xs text-zinc-500 dark:text-zinc-300">
      This browser only
    </p>
  );
}
