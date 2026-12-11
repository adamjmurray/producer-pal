// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// Where the running device sits in the Live Set. Only V8 can read it, and it
// changes whenever the user moves or renames the device, so it's asked for
// each time and never kept.

import Max from "max-api";
import {
  HOST_DEVICE_ROUTE,
  type HostDevice,
} from "#src/shared/max/contracts/device-install-contract.ts";
import { hostDeviceOf } from "#src/shared/max/host-device.ts";
import { registerNodeRoute } from "../node-request-protocol.ts";

const waiting = new Set<(device: HostDevice | null) => void>();

/**
 * Ask the device where it is. Safe to run concurrently: one answer settles
 * every ask in flight.
 *
 * @param timeoutMs - How long to wait for the answer
 * @returns The device's path and name, or null when it didn't say in time
 */
export function askHostDevice(timeoutMs: number): Promise<HostDevice | null> {
  return new Promise((resolve) => {
    const settle = (device: HostDevice | null): void => {
      clearTimeout(timer);
      waiting.delete(settle);
      resolve(device);
    };

    const timer = setTimeout(() => settle(null), timeoutMs);

    waiting.add(settle);
    // Rides the "config" outlet, the one Node → V8 message the patch passes on
    // by name. The 1 is a dummy value.
    void Max.outlet("config", "reportHostDevice", 1);
  });
}

/** Register the route the device answers on. */
export function registerHostDeviceRoute(): void {
  registerNodeRoute(HOST_DEVICE_ROUTE, (args) => {
    const device = hostDeviceOf(args);

    for (const settle of waiting) {
      settle(device);
    }

    return {};
  });
}
