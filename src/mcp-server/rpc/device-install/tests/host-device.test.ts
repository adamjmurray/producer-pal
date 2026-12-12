// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import Max from "max-api";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { HOST_DEVICE_ROUTE } from "#src/shared/max/contracts/device-install-contract.ts";
import { dispatchNodeRoute } from "../../../tests/config-dir-test-helpers.ts";
import { clearNodeRoutes } from "../../node-request-protocol.ts";
import { askHostDevice, registerHostDeviceRoute } from "../host-device.ts";

const DEVICE = {
  path: "live_set tracks 2 devices 0",
  name: "Producer_Pal 2.5.0",
};

describe("askHostDevice", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    clearNodeRoutes();
    registerHostDeviceRoute();
    vi.mocked(Max.outlet).mockClear();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  /**
   * Answer as the device would.
   * @param args - What the device sends
   * @returns Node's response to the device
   */
  function answer(args: object): ReturnType<typeof dispatchNodeRoute> {
    // The helper reads the first outlet call, which would be the ask.
    vi.mocked(Max.outlet).mockClear();

    return dispatchNodeRoute(HOST_DEVICE_ROUTE, args);
  }

  it("asks the device and returns its path and name", async () => {
    const ask = askHostDevice(1000);

    expect(Max.outlet).toHaveBeenCalledWith("config", "reportHostDevice", 1);
    await expect(answer(DEVICE)).resolves.toStrictEqual({
      success: true,
      result: {},
    });
    await expect(ask).resolves.toStrictEqual(DEVICE);
  });

  it("settles every ask in flight with one answer", async () => {
    const asks = [askHostDevice(1000), askHostDevice(2000)];

    await answer(DEVICE);

    await expect(Promise.all(asks)).resolves.toStrictEqual([DEVICE, DEVICE]);
  });

  it.each([
    ["nothing", {}],
    ["an empty path", { path: "", name: "Producer_Pal" }],
    ["no name", { path: DEVICE.path }],
    ["an empty name", { path: DEVICE.path, name: "" }],
  ])("gives null when the device sends %s", async (_, args) => {
    const ask = askHostDevice(1000);

    await answer(args);

    await expect(ask).resolves.toBeNull();
  });

  it("gives null once the wait runs out", async () => {
    const ask = askHostDevice(1000);

    await vi.advanceTimersByTimeAsync(1000);

    await expect(ask).resolves.toBeNull();
  });
});
