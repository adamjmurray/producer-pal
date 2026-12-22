// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { type HostDevice } from "./contracts/device-install-contract.ts";

/**
 * Read a device's answer to "where are you?", as sent over Max or HTTP.
 * @param value - What was received
 * @returns The device's path and name, or null when it didn't say both
 */
export function hostDeviceOf(value: unknown): HostDevice | null {
  const { path, name } = (value ?? {}) as Record<string, unknown>;

  // An empty name would be refused by the remote script, so go by name instead.
  return typeof path === "string" &&
    path !== "" &&
    typeof name === "string" &&
    name !== ""
    ? { path, name }
    : null;
}
