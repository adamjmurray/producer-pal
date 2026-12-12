// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { lookupMockObject } from "#src/test/mocks/mock-registry.ts";

/**
 * Make Live refuse the note read of one clip. The first piece of a split keeps
 * the original id, so this fails that piece alone.
 * @param clipId - The clip the call names
 */
export function failNoteReadOf(clipId: string): void {
  const piece = lookupMockObject(clipId);
  const origCall = piece?.call.getMockImplementation();

  piece?.call.mockImplementation((method: string, ...args: unknown[]) => {
    if (method === "get_notes_extended") {
      throw new Error("Live refused the note read");
    }

    return origCall?.(method, ...args);
  });
}
