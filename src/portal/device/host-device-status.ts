// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { type HostDevice } from "#src/shared/max/contracts/device-install-contract.ts";
import { hostDeviceOf } from "#src/shared/max/host-device.ts";

// The device waits up to 3 s for its own V8 code, so give it a little more.
const STATUS_TIMEOUT_MS = 4000;

/**
 * Where the running device says it is, off its GET /status. Never throws: a
 * device too old to say, one that doesn't answer, or one behind a Host the
 * DNS-rebinding guard refuses all give null, and the swap then finds the
 * device by name.
 * @param mcpUrl - The device's MCP URL
 * @param limitMs - The most the GET may take, if less than its own limit
 * @returns The device's Live path and name, or null
 */
export async function hostDeviceFromStatus(
  mcpUrl: string,
  limitMs = STATUS_TIMEOUT_MS,
): Promise<HostDevice | null> {
  try {
    const response = await fetch(new URL("/status", mcpUrl), {
      signal: AbortSignal.timeout(Math.min(limitMs, STATUS_TIMEOUT_MS)),
    });
    const { device } = (await response.json()) as { device?: unknown };

    return hostDeviceOf(device);
  } catch {
    return null;
  }
}
