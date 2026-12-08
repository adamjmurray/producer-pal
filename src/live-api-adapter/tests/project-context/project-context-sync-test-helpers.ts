// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// Shared by the project-context sync tests. A test file must still
// `vi.mock` node-request-v8-protocol.ts and v8-max-console.ts itself: the mocks
// apply to this module's imports too.

import { vi } from "vitest";
import { requestNode } from "#src/live-api-adapter/protocols/node-request-v8-protocol.ts";
import { emitWarning } from "#src/shared/max/v8-max-console.ts";
import { registerMockObject } from "#src/test/mocks/mock-registry.ts";

export const mockRequestNode = vi.mocked(requestNode);
export const mockWarn = vi.mocked(emitWarning);

export const SAVED_PATH = "/Users/x/MySong Project/MySong.als";

/**
 * Register the mock live_set with a given file_path (null = unsaved).
 * @param filePath - The file_path the mock live_set should report (null = unsaved)
 */
export function setFilePath(filePath: string | null): void {
  registerMockObject("live_set", {
    path: "live_set",
    properties: { file_path: filePath ?? "" },
  });
}

/**
 * Make the next projectContext.sync resolve as a given route action.
 * @param action - The action the mocked route should report
 * @param content - Restored content to include (for the restore action)
 */
export function mockSyncResult(
  action: "restore" | "backup" | "clear" | "none" | "failed" | "unreadable",
  content?: string,
): void {
  mockRequestNode.mockResolvedValueOnce({
    success: true,
    result: content == null ? { action } : { action, content },
  });
}
