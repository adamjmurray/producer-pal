// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// A freshly loaded device has tracked nothing yet. The suite-wide setup resets
// tracking before every test, so this loads the module anew instead.

import { describe, expect, it, vi } from "vitest";

describe("live-api release on a fresh load", () => {
  it("releases nothing, and reports nothing, for the first request", async () => {
    vi.resetModules();

    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const { beginLiveApiScope, endLiveApiScope } =
      await import("#src/live-api-adapter/live-api-release.ts");

    beginLiveApiScope();
    endLiveApiScope();

    expect(errorSpy).not.toHaveBeenCalled();
  });
});
