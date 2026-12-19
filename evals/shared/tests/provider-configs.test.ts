// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it, vi } from "vitest";
import {
  ANTHROPIC_CONFIG,
  localApiKey,
  validateApiKey,
} from "../provider-configs.ts";

describe("validateApiKey", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("throws for a required key that is unset", () => {
    vi.stubEnv("ANTHROPIC_KEY", "");
    expect(() => validateApiKey(ANTHROPIC_CONFIG)).toThrow(
      "API key for Anthropic is not set",
    );
  });
});

describe("localApiKey", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  const UNSLOTH = "http://localhost:8888/v1";

  it("prefers LOCAL_API_KEY, then Unsloth's key, then 'local'", () => {
    vi.stubEnv("LOCAL_API_KEY", "lm");
    vi.stubEnv("UNSLOTH_LOCAL_API_KEY", "sk-unsloth");
    expect(localApiKey(UNSLOTH)).toBe("lm");

    vi.stubEnv("LOCAL_API_KEY", "");
    expect(localApiKey(UNSLOTH)).toBe("sk-unsloth");

    vi.stubEnv("UNSLOTH_LOCAL_API_KEY", "");
    expect(localApiKey(UNSLOTH)).toBe("local");
  });

  it.each([
    "http://127.0.0.1:8888",
    "http://[::1]:8888/v1",
    "http://localhost:8888/v1",
  ])("sends Unsloth's key to %s", (url) => {
    vi.stubEnv("LOCAL_API_KEY", "");
    vi.stubEnv("UNSLOTH_LOCAL_API_KEY", "sk-unsloth");
    expect(localApiKey(url)).toBe("sk-unsloth");
  });

  it.each([
    "http://localhost:11434/v1",
    "http://localhost:1234/v1",
    "http://192.168.1.20:8888/v1",
    "http://example.com:8888/v1",
    "http://localhost/v1",
    "not a url",
  ])("keeps Unsloth's key from %s", (url) => {
    vi.stubEnv("LOCAL_API_KEY", "");
    vi.stubEnv("UNSLOTH_LOCAL_API_KEY", "sk-unsloth");
    expect(localApiKey(url)).toBe("local");
  });
});
