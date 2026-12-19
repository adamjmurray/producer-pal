// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// A lookup in Live's browser that reports success but carries nothing is a
// failure to look it up, not a device to load.

import { beforeEach, describe, expect, it, vi } from "vitest";
import { requestNode } from "#src/live-api-adapter/protocols/node-request-v8-protocol.ts";
import { registerMockObject } from "#src/test/mocks/mock-registry.ts";
import { createDevice } from "../../create-device.ts";

vi.mock(
  import("#src/live-api-adapter/protocols/node-request-v8-protocol.ts"),
  () => ({
    requestNode: vi.fn(),
    handleNodeResponse: vi.fn(),
  }),
);

describe("createDevice — a lookup that succeeds with no answer", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    registerMockObject("live-set", { path: "live_set" });
    vi.mocked(requestNode).mockResolvedValue({ success: true });
  });

  it("says there was no answer for a device in the browser", async () => {
    await expect(
      createDevice({ device: "Pro-Q 4", path: "t0" }),
    ).rejects.toThrow(
      `could not look up "Pro-Q 4" in Live's browser: no answer`,
    );
  });

  it("says it couldn't look up the plug-in for a hosted one", async () => {
    await expect(
      createDevice({ device: "Serum 2 FX", hosted: true, path: "t0/d+" }),
    ).rejects.toThrow("could not look up the plug-in");
  });
});
