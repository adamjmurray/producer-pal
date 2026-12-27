// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import {
  SYSTEM_INSTRUCTION,
  getModelName,
  resolveSystemInstruction,
} from "#webui/lib/config";

describe("config", () => {
  describe("SYSTEM_INSTRUCTION", () => {
    it("is a non-empty string", () => {
      expect(typeof SYSTEM_INSTRUCTION).toBe("string");
      expect(SYSTEM_INSTRUCTION.length).toBeGreaterThan(0);
    });

    it("contains key concepts", () => {
      expect(SYSTEM_INSTRUCTION).toContain("Producer Pal");
      expect(SYSTEM_INSTRUCTION).toContain("Ableton Live");
    });
  });

  describe("resolveSystemInstruction", () => {
    it("falls back to the built-in for blank/absent overrides", () => {
      expect(resolveSystemInstruction()).toBe(SYSTEM_INSTRUCTION);
      expect(resolveSystemInstruction("")).toBe(SYSTEM_INSTRUCTION);
      expect(resolveSystemInstruction("   \n ")).toBe(SYSTEM_INSTRUCTION);
      expect(resolveSystemInstruction(null)).toBe(SYSTEM_INSTRUCTION);
    });

    it("uses a non-blank override verbatim", () => {
      expect(resolveSystemInstruction("My custom prompt")).toBe(
        "My custom prompt",
      );
    });
  });

  describe("getModelName", () => {
    it("returns display name for gemini-4-carbon", () => {
      expect(getModelName("gemini-4-carbon")).toBe("Gemini 4 Carbon");
    });

    it("returns display name for gemini-helium", () => {
      expect(getModelName("gemini-helium")).toBe("Gemini Helium");
    });

    it("returns display name for Anthropic models", () => {
      // ANTHROPIC_MODELS was missing from ALL_MODELS, so Anthropic ids rendered
      // as the raw id (e.g. in the chat header and LockedSettingsNotice).
      expect(getModelName("claude-opus-5-5")).toBe("Claude Opus 5.5");
      expect(getModelName("claude-sonnet-5-5")).toBe("Claude Sonnet 5.5");
    });

    it("strips [Paid] tag from OpenRouter model labels", () => {
      expect(getModelName("google/gemini-4-carbon")).toBe(
        "Google Gemini 4 Carbon",
      );
    });

    it("strips [Free] tag from OpenRouter model labels", () => {
      expect(getModelName("google/gemma-4-31b-it:free")).toBe(
        "Google Gemma 4 31B",
      );
      expect(getModelName("~z-ai/glm-latest:free")).toBe("Z.ai GLM (latest)");
    });

    it("returns the modelId unchanged for unknown models", () => {
      expect(getModelName("unknown-model")).toBe("unknown-model");
      expect(getModelName("gemini-1.5-pro")).toBe("gemini-1.5-pro");
    });
  });
});
