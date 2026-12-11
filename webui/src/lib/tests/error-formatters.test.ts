// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { normalizeErrorMessage } from "#webui/lib/error-formatters";

describe("normalizeErrorMessage", () => {
  beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("returns Error message unchanged when it already starts with 'Error'", () => {
    expect(normalizeErrorMessage(new Error("boom"))).toBe("Error: boom");
  });

  it("leaves a message that already starts with 'Error' alone", () => {
    expect(normalizeErrorMessage("Error: already prefixed")).toBe(
      "Error: already prefixed",
    );
  });

  it("prefixes 'Error: ' to string values that don't start with 'Error'", () => {
    expect(normalizeErrorMessage("network down")).toBe("Error: network down");
  });

  it("describes a provider error payload with its code and error type", () => {
    expect(
      normalizeErrorMessage({
        code: 429,
        message: "Provider returned error",
        metadata: { error_type: "rate_limit_exceeded" },
      }),
    ).toBe("Error: Provider returned error (429: rate_limit_exceeded)");
  });

  it("unwraps a payload nested under an 'error' key", () => {
    expect(
      normalizeErrorMessage({
        error: { message: "Insufficient credits", code: 402 },
      }),
    ).toBe("Error: Insufficient credits (402)");
  });

  it("reads a top-level 'type' when there is no metadata", () => {
    expect(
      normalizeErrorMessage({
        message: "Bad request",
        type: "invalid_request",
      }),
    ).toBe("Error: Bad request (invalid_request)");
  });

  it("uses a string 'error' field as the message", () => {
    expect(normalizeErrorMessage({ error: "upstream timeout" })).toBe(
      "Error: upstream timeout",
    );
  });

  it("falls back to JSON for payloads with no message", () => {
    expect(normalizeErrorMessage({ code: 42 })).toBe('Error: {"code":42}');
  });

  it("names the failure for payloads JSON cannot serialize", () => {
    const circular: Record<string, unknown> = { code: 500 };

    circular.self = circular;

    expect(normalizeErrorMessage(circular)).toBe(
      "Error: [unserializable error payload]",
    );
  });

  it("prefixes 'Error: ' to other non-string values", () => {
    expect(normalizeErrorMessage(42)).toBe("Error: 42");
  });

  it("explains a local server's unloaded-model error", () => {
    const error = new Error(
      "No model loaded. Call POST /inference/load first.",
    );

    expect(normalizeErrorMessage(error)).toMatch(
      /^Error: The model isn't loaded\. Load it in Unsloth Desktop/,
    );
  });

  // A stream's error part arrives as the server's plain error object.
  it.each([
    [
      "No models loaded. Please load a model in the developer page or use " +
        "the 'lms load' command.",
      "Load it in Bionic / LM Studio",
    ],
    [
      "No model loaded. Call POST /inference/load first. Or enable Model " +
        "auto-switch (Settings > API) to load a requested model automatically.",
      "Load it in Unsloth Desktop",
    ],
  ])("explains an unloaded-model error payload: %s", (message, fix) => {
    const text = normalizeErrorMessage({
      message,
      type: "invalid_request_error",
    });

    expect(text).toMatch(/^Error: The model isn't loaded\./);
    expect(text).toContain(fix);
    expect(text).not.toContain("invalid_request_error");
  });
});
