// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import {
  HOST_DEVICE_ACK_TIMEOUT_MS,
  HOST_DEVICE_ROUTE,
  type HostDevice,
} from "#src/shared/max/contracts/device-install-contract.ts";
import { errorMessage } from "#src/shared/error-message.ts";
import { maxError } from "#src/shared/max/v8-max-console.ts";
import { detachWarningCapture } from "#src/shared/max/v8-warning-capture.ts";
import { beginLiveApiScope, endLiveApiScope } from "../live-api-release.ts";
import { requestNode } from "./node-request-v8-protocol.ts";

/**
 * Tell Node where this device sits in the Live Set and what it's called, read
 * fresh each time: the user can move or rename it at any moment. Answers `{}`
 * when the device can't be read, so Node stops waiting either way.
 */
export function answerHostDevice(): void {
  const device = readHostDevice();

  // Detached: a void-ed async call outlives any request that might be running.
  detachWarningCapture(async () => {
    const response = await requestNode(
      HOST_DEVICE_ROUTE,
      device ?? {},
      HOST_DEVICE_ACK_TIMEOUT_MS,
    );

    if (!response.success) {
      maxError(
        `Producer Pal couldn't tell the server where the device is (${response.error}).`,
      );
    }
  });
}

/**
 * @returns The device's path and name, or null when Live won't say
 */
function readHostDevice(): HostDevice | null {
  beginLiveApiScope();

  try {
    const device = LiveAPI.from("this_device");
    const path = device.path;

    return path === ""
      ? null
      : { path, name: String(device.getProperty("name")) };
  } catch (error) {
    maxError(
      `Producer Pal couldn't read its own device: ${errorMessage(error)}`,
    );

    return null;
  } finally {
    endLiveApiScope();
  }
}
