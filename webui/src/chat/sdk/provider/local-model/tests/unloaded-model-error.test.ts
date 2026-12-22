// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { unloadedModelError } from "#webui/chat/sdk/provider/local-model/unloaded-model-error";

const LM_STUDIO =
  "No models loaded. Please load a model in the developer page or use the " +
  "'lms load' command.";
const UNSLOTH =
  "No model loaded. Call POST /inference/load first. Or enable Model " +
  "auto-switch (Settings > API) to load a requested model automatically.";

describe("unloadedModelError", () => {
  it("tells an LM Studio user to load the model or turn on just-in-time loading", () => {
    expect(unloadedModelError(LM_STUDIO)).toBe(
      "The model isn't loaded. Load it in Bionic / LM Studio, or turn on " +
        "Just-in-time model loading under Settings → Local Model API so the " +
        "model loads when you send a message.",
    );
  });

  it("tells an Unsloth user to load the model or turn on Model auto-switch", () => {
    expect(unloadedModelError(UNSLOTH)).toBe(
      "The model isn't loaded. Load it in Unsloth Desktop, or turn on Model " +
        "auto-switch under Settings → API & Deploy so the model loads when " +
        "you send a message.",
    );
  });

  it("recognizes Unsloth without its auto-switch hint", () => {
    expect(
      unloadedModelError("No model loaded. Call POST /inference/load first."),
    ).toContain("Unsloth Desktop");
  });

  it("leaves a 'no model loaded' error from another server alone", () => {
    expect(unloadedModelError("No model loaded.")).toBeUndefined();
  });

  it("leaves other errors alone", () => {
    expect(unloadedModelError("model not found")).toBeUndefined();
  });
});
