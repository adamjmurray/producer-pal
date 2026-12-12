// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { beforeEach, describe, expect, it, vi } from "vitest";
import { VERSION } from "#src/shared/config.ts";
import { withExpressApp } from "../express-app-test-helpers.ts";

const { mockLinkCheck, mockAskHostDevice } = vi.hoisted(() => ({
  mockLinkCheck: vi.fn(),
  mockAskHostDevice: vi.fn(),
}));

vi.mock(import("../../rpc/link-check/link-check.ts"), () => ({
  linkCheck: mockLinkCheck,
  registerLinkCheckRoute: vi.fn(),
}));

vi.mock(import("../../rpc/device-install/host-device.ts"), () => ({
  askHostDevice: mockAskHostDevice,
  registerHostDeviceRoute: vi.fn(),
}));

const DEVICE = { path: "live_set tracks 2 devices 0", name: "Producer_Pal" };

describe("GET /status", () => {
  beforeEach(() => {
    mockLinkCheck.mockReset();
    mockAskHostDevice.mockReset();
  });

  it.each([
    [true, DEVICE],
    [false, null],
  ])(
    "says which server this is, whether the device answered (%s) and where it is",
    async (deviceAnswered, device) => {
      mockLinkCheck.mockResolvedValue(deviceAnswered);
      mockAskHostDevice.mockResolvedValue(device);

      const { cacheControl, body } = await withExpressApp(async (baseUrl) => {
        const response = await fetch(`${baseUrl}/status`);

        return {
          cacheControl: response.headers.get("cache-control"),
          body: (await response.json()) as Record<string, unknown>,
        };
      });

      expect(cacheControl).toBe("no-store");
      expect(body).toStrictEqual({
        version: VERSION,
        pid: process.pid,
        startedAt: expect.stringMatching(/^\d{4}-\d\d-\d\dT/),
        deviceAnswered,
        deviceFile: null,
        device,
      });
    },
  );
});
