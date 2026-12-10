// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it, vi } from "vitest";
import {
  ANTHROPIC_CONFIG,
  LOCAL_CONFIG,
  validateApiKey,
} from "../provider-configs.ts";

describe("validateApiKey", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("prefers LOCAL_API_KEY, then UNSLOTH_LOCAL_API_KEY, then 'local'", () => {
    vi.stubEnv("LOCAL_API_KEY", "lm");
    vi.stubEnv("UNSLOTH_LOCAL_API_KEY", "sk-unsloth");
    expect(validateApiKey(LOCAL_CONFIG)).toBe("lm");

    vi.stubEnv("LOCAL_API_KEY", "");
    expect(validateApiKey(LOCAL_CONFIG)).toBe("sk-unsloth");

    vi.stubEnv("UNSLOTH_LOCAL_API_KEY", "");
    expect(validateApiKey(LOCAL_CONFIG)).toBe("local");
  });

  it("throws for a required key that is unset", () => {
    vi.stubEnv("ANTHROPIC_KEY", "");
    expect(() => validateApiKey(ANTHROPIC_CONFIG)).toThrow(
      "API key for Anthropic is not set",
    );
  });
});
