// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import {
  DEVICE_REPORT_ROUTE,
  type DeviceReportArgs,
} from "#src/shared/max/contracts/device-install-contract.ts";
import { emitWarning } from "#src/shared/max/v8-max-console.ts";
import { detachWarningCapture } from "#src/shared/max/v8-warning-capture.ts";
import { requestNode } from "./node-request-v8-protocol.ts";

/**
 * Tell Node where this device's file is. Only the device's patcher knows, and
 * the Live Set references the device by that path. Best-effort: a device with
 * no file path just stays unknown.
 */
export function reportDeviceFile(): void {
  const patcher = (globalThis as { patcher?: { filepath?: unknown } }).patcher;
  const filepath = patcher?.filepath;

  if (typeof filepath !== "string" || filepath === "") {
    emitWarning("Could not read this device's file path.");

    return;
  }

  const args: DeviceReportArgs = { filepath };

  // Detached: a void-ed async call outlives any request that might be running.
  detachWarningCapture(async () => {
    const response = await requestNode(DEVICE_REPORT_ROUTE, args);

    if (!response.success) {
      emitWarning(
        `Could not report this device's file path: ${response.error}`,
      );
    }
  });
}
