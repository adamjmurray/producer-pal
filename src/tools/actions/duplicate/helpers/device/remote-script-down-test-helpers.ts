// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { vi } from "vitest";
import { requestNode } from "#src/live-api-adapter/protocols/node-request-v8-protocol.ts";

/**
 * Make the remote script answer that it isn't running, so a device copy takes
 * the temp-track route. The test file mocks the node-request module.
 */
export function remoteScriptDown(): void {
  vi.mocked(requestNode).mockResolvedValue({
    success: true,
    result: { available: false },
  });
}
