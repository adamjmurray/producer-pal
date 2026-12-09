// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { beforeEach, describe, expect, it, vi } from "vitest";
import { VERSION } from "#src/shared/config.ts";
import { withExpressApp } from "../express-app-test-helpers.ts";

const { mockLinkCheck } = vi.hoisted(() => ({ mockLinkCheck: vi.fn() }));

vi.mock(import("../../rpc/link-check/link-check.ts"), () => ({
  linkCheck: mockLinkCheck,
  registerLinkCheckRoute: vi.fn(),
}));

describe("GET /status", () => {
  beforeEach(() => {
    mockLinkCheck.mockReset();
  });

  it.each([true, false])(
    "says which server this is and whether the device answered (%s)",
    async (deviceAnswered) => {
      mockLinkCheck.mockResolvedValue(deviceAnswered);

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
      });
    },
  );
});
