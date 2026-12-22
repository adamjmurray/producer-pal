// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { type LanguageModel } from "ai";
import { describe, expect, it, vi } from "vitest";
import {
  MAX_REQUEST_IMAGES,
  MISTRAL_MAX_REQUEST_IMAGES,
} from "#webui/chat/sdk/build-model-messages";
import { type ChatMessage } from "#webui/chat/sdk/types";
import { SYSTEM_INSTRUCTION } from "#webui/lib/config";

// Mock provider-factories to avoid real OpenAI client creation
const mockModel = { modelId: "test-model" } as unknown as LanguageModel;

vi.mock(import("#webui/chat/sdk/provider/provider-factories"), () => ({
  createProviderModel: vi.fn(() => mockModel),
}));

import { fetchLocalModels } from "#webui/chat/sdk/provider/local-model/local-model-catalog";
import { createProviderModel } from "#webui/chat/sdk/provider/provider-factories";
import { chatAdapter } from "#webui/hooks/chat/adapter";

describe("chatAdapter", () => {
  describe("createClient", () => {
    it("creates a ChatSdkClient instance", () => {
      const config = {
        model: {
          modelId: "test",
          provider: "openai",
          specificationVersion: "v3",
        } as never,
      };
      const client = chatAdapter.createClient("test-key", config);

      expect(client).toBeDefined();
      expect(client.chatHistory).toStrictEqual([]);
    });

    it("passes chat history from config", () => {
      const chatHistory: ChatMessage[] = [{ role: "user", content: "Hello" }];
      const config = {
        model: {
          modelId: "test",
          provider: "openai",
          specificationVersion: "v3",
        } as never,
        chatHistory,
      };
      const client = chatAdapter.createClient("test-key", config);

      expect(client.chatHistory).toStrictEqual(chatHistory);
    });
  });

  describe("buildConfig", () => {
    /**
     * Build a config for one provider's thinking mapping — the axis these
     * cases vary. Model and thinking default to the Anthropic pair most of
     * them use.
     * @param provider - Provider id passed through extraParams
     * @param thinking - Thinking level to map
     * @param model - Model id
     * @returns The built config
     */
    const buildForProvider = (
      provider: string,
      thinking = "Default",
      model = "claude-sonnet-4-6-20250514",
    ) =>
      chatAdapter.buildConfig(model, thinking, {}, undefined, {
        ...extraParams,
        provider,
      });
    const extraParams = {
      provider: "openai",
      apiKey: "test-key",
      baseUrl: undefined,
    };

    it("caps request images at Mistral's limit for Mistral only", () => {
      expect(buildForProvider("mistral").maxRequestImages).toBe(
        MISTRAL_MAX_REQUEST_IMAGES,
      );
      expect(buildForProvider("anthropic").maxRequestImages).toBe(
        MAX_REQUEST_IMAGES,
      );
    });

    it.each([
      ["openrouter", "mistralai/mistral-large-4-0"],
      ["vercel", "mistral/pixtral-large-latest"],
    ])("caps Mistral models on %s at Mistral's limit", (provider, model) => {
      expect(
        buildForProvider(provider, "Default", model).maxRequestImages,
      ).toBe(MISTRAL_MAX_REQUEST_IMAGES);
    });

    it("carries smallModelMode from extraParams onto the config", () => {
      const on = chatAdapter.buildConfig("gpt-4o", "default", {}, undefined, {
        ...extraParams,
        smallModelMode: true,
      });

      expect(on.smallModelMode).toBe(true);

      // Absent in extraParams coerces to false so the header is always explicit.
      const off = chatAdapter.buildConfig(
        "gpt-4o",
        "default",
        {},
        undefined,
        extraParams,
      );

      expect(off.smallModelMode).toBe(false);
    });

    it("uses a locked smallModelMode over the current setting", () => {
      const config = chatAdapter.buildConfig(
        "gpt-4o",
        "default",
        {},
        undefined,
        {
          ...extraParams,
          lockedSmallModelMode: true,
          smallModelMode: false,
        },
      );

      expect(config.smallModelMode).toBe(true);
    });

    it("carries the current notation onto the config for a new conversation", () => {
      // Without this the chat sent no notation header at all and every request
      // fell through to the device global, so flipping the dropdown re-taught an
      // open conversation mid-turn.
      const config = chatAdapter.buildConfig(
        "gpt-4o",
        "default",
        {},
        undefined,
        {
          ...extraParams,
          notation: "stark",
        },
      );

      expect(config.notation).toBe("stark");
    });

    it("uses a locked notation over the current setting", () => {
      const config = chatAdapter.buildConfig(
        "gpt-4o",
        "default",
        {},
        undefined,
        {
          ...extraParams,
          lockedNotation: "stark",
          notation: "barbeat",
        },
      );

      expect(config.notation).toBe("stark");
    });

    it("omits the notation key entirely when the caller has none", () => {
      // Present-but-undefined would read as an opinion; the key has to be absent
      // so the request carries no header and the device global still wins.
      const config = chatAdapter.buildConfig(
        "gpt-4o",
        "default",
        {},
        undefined,
        extraParams,
      );

      expect(config).not.toHaveProperty("notation");
    });

    it("passes enabled tools to config", () => {
      const enabledTools = { "ppal-connect": true, "ppal-read": false };
      const config = chatAdapter.buildConfig(
        "gpt-4o",
        "default",
        enabledTools,
        undefined,
        extraParams,
      );

      expect(config.enabledTools).toStrictEqual(enabledTools);
    });

    it("passes chat history to config", () => {
      const history: ChatMessage[] = [{ role: "user", content: "Hello" }];
      const config = chatAdapter.buildConfig(
        "gpt-4o",
        "default",
        {},
        history,
        extraParams,
      );

      expect(config.chatHistory).toStrictEqual(history);
    });

    it("uses the built-in system instruction when no override is provided", () => {
      const config = chatAdapter.buildConfig(
        "gpt-4o",
        "default",
        {},
        undefined,
        extraParams,
      );

      expect(config.systemInstruction).toBe(SYSTEM_INSTRUCTION);
    });

    it("fully replaces the system instruction with a non-blank override", () => {
      const config = chatAdapter.buildConfig(
        "gpt-4o",
        "default",
        {},
        undefined,
        {
          ...extraParams,
          systemInstructionOverride: "You are a terse studio engineer.",
        },
      );

      expect(config.systemInstruction).toBe("You are a terse studio engineer.");
    });

    it("falls back to the built-in instruction when the override is blank", () => {
      const config = chatAdapter.buildConfig(
        "gpt-4o",
        "default",
        {},
        undefined,
        { ...extraParams, systemInstructionOverride: "   \n  " },
      );

      expect(config.systemInstruction).toBe(SYSTEM_INSTRUCTION);
    });

    it("uses a locked system instruction over the current override", () => {
      // A restored conversation carries its locked snapshot; it wins over the
      // current global override so continuing the chat sends what it started
      // with.
      const config = chatAdapter.buildConfig(
        "gpt-4o",
        "default",
        {},
        undefined,
        {
          ...extraParams,
          lockedSystemInstruction: "Locked prompt from when the chat started.",
          systemInstructionOverride: "A newer global override.",
        },
      );

      expect(config.systemInstruction).toBe(
        "Locked prompt from when the chat started.",
      );
    });

    it("sets reasoning effort and summary for openai reasoning model with Max thinking", () => {
      const config = buildForProvider("openai", "Max", "o3-mini");

      expect(config.providerOptions).toStrictEqual({
        openai: { reasoningEffort: "high", reasoningSummary: "auto" },
      });
    });

    it("includes reasoningSummary for an openai reasoning model", () => {
      const config = buildForProvider("openai", "Max", "gpt-5.2");

      expect(config.providerOptions).toStrictEqual({
        openai: { reasoningEffort: "xhigh", reasoningSummary: "auto" },
      });
    });

    it("sends a reasoningSummary but no effort for openai reasoning model with Default thinking", () => {
      const config = buildForProvider("openai", "Default", "gpt-5.2");

      expect(config.providerOptions).toStrictEqual({
        openai: { reasoningSummary: "auto" },
      });
    });

    it("sends none and no summary for a gpt-6 model that accepts none with Off thinking", () => {
      const config = buildForProvider("openai", "Off", "gpt-6-luna");

      expect(config.providerOptions).toStrictEqual({
        openai: { reasoningEffort: "none", reasoningSummary: null },
      });
    });

    it("sends low for a gpt-6 model that rejects none with Off thinking", () => {
      const config = buildForProvider("openai", "Off", "gpt-6.1-sol");

      expect(config.providerOptions).toStrictEqual({
        openai: { reasoningEffort: "low", reasoningSummary: null },
      });
    });

    it("sends nothing for Off on a model that can't stop reasoning and isn't in the SDK table", () => {
      const config = buildForProvider("openai", "Off", "o3-mini");

      expect(config.providerOptions).toBeUndefined();
    });

    it("sets reasoning for openrouter provider with Max thinking", () => {
      const config = buildForProvider("openrouter", "Max", "some-model");

      expect(config.providerOptions).toStrictEqual({
        openrouter: {
          reasoning: {
            effort: "xhigh",
          },
        },
      });
    });

    it("sets Gemini thinkingConfig for Max thinking", () => {
      const config = buildForProvider("gemini", "Max", "gemini-2.5-flash");

      expect(config.providerOptions).toStrictEqual({
        google: {
          thinkingConfig: {
            thinkingBudget: 16384,
            includeThoughts: true,
          },
        },
      });
    });

    it("asks Gemini for thoughts without a budget for Default thinking", () => {
      const config = buildForProvider("gemini", "Default", "gemini-2.0-flash");

      expect(config.providerOptions).toStrictEqual({
        google: {
          thinkingConfig: { includeThoughts: true },
        },
      });
    });

    it("returns undefined providerOptions for Gemini with Off thinking", () => {
      const config = buildForProvider("gemini", "Off", "gemini-2.0-flash");

      expect(config.providerOptions).toBeUndefined();
    });

    it("returns undefined providerOptions for default thinking", () => {
      const config = chatAdapter.buildConfig(
        "gpt-4o",
        "default",
        {},
        undefined,
        extraParams,
      );

      expect(config.providerOptions).toBeUndefined();
    });

    it("sets ollama reasoningEffort high for Max thinking", () => {
      const config = buildForProvider("ollama", "Max", "qwq");

      expect(config.providerOptions).toStrictEqual({
        ollama: { reasoningEffort: "high" },
      });
    });

    it("sets ollama reasoningEffort none for Off thinking", () => {
      const config = buildForProvider("ollama", "Off", "qwq");

      expect(config.providerOptions).toStrictEqual({
        ollama: { reasoningEffort: "none" },
      });
    });

    it("returns undefined providerOptions for ollama with Default thinking", () => {
      const config = buildForProvider("ollama", "Default", "llama3");

      expect(config.providerOptions).toBeUndefined();
    });

    it("enables openrouter reasoning without an effort for Default thinking", () => {
      const config = buildForProvider("openrouter", "Default", "some-model");

      expect(config.providerOptions).toStrictEqual({
        openrouter: { reasoning: { enabled: true } },
      });
    });

    it("sets reasoning effort none for openrouter with Off thinking", () => {
      const config = buildForProvider("openrouter", "Off", "some-model");

      expect(config.providerOptions).toStrictEqual({
        openrouter: { reasoning: { effort: "none" } },
      });
    });

    it("sets anthropic adaptive thinking with max effort for Max thinking", () => {
      const config = buildForProvider("anthropic", "Max");

      expect(config.providerOptions).toStrictEqual({
        anthropic: {
          thinking: { type: "adaptive" },
          effort: "max",
        },
      });
    });

    it("sets anthropic adaptive thinking with no effort for Default thinking", () => {
      const config = buildForProvider("anthropic");

      expect(config.providerOptions).toStrictEqual({
        anthropic: { thinking: { type: "adaptive" } },
      });
    });

    it("returns undefined provider options for anthropic with Off thinking", () => {
      const config = buildForProvider("anthropic", "Off");

      expect(config.providerOptions).toBeUndefined();
    });

    it("omits thinking for a pre-3.7 anthropic model even when thinking is active", () => {
      // Pre-3.7 ids (only reachable via the "Other..." input) reject any
      // `thinking` field with a 400, so no adaptive payload must be sent.
      const config = buildForProvider(
        "anthropic",
        "Max",
        "claude-3-5-sonnet-20241022",
      );

      expect(config.providerOptions).toBeUndefined();
    });

    it("asks for a reasoning summary without an effort on a pre-5.1 gpt-5", () => {
      // gpt-5.0 reasons but predates reasoning_effort.
      const config = buildForProvider("openai", "Default", "gpt-5");

      expect(config.providerOptions).toStrictEqual({
        openai: { reasoningSummary: "auto" },
      });
    });

    it("builds without extraParams at all", () => {
      // External callers may pass none; the locked-snapshot lookups must not
      // dereference undefined.
      const config = chatAdapter.buildConfig("gpt-4o", "Off", {}, undefined);

      expect(config.smallModelMode).toBe(false);
      expect(config.notation).toBeUndefined();
    });

    it("sends Mistral the strongest effort its model takes for Max", () => {
      const config = buildForProvider(
        "mistral",
        "Max",
        "mistral-medium-latest",
      );

      expect(config.providerOptions).toStrictEqual({
        mistral: { reasoningEffort: "high" },
      });
    });

    it("buildProviderOptions callback rebuilds options with overridden thinking", () => {
      const config = buildForProvider("anthropic", "Max");

      // Original config has Max thinking (adaptive with max effort)
      expect(config.providerOptions).toStrictEqual({
        anthropic: { thinking: { type: "adaptive" }, effort: "max" },
      });

      // Callback rebuilds with overridden thinking level
      const overridden = config.buildProviderOptions!("Off");

      expect(overridden).toBeUndefined();
    });

    it("fits a local model's level to the levels its server listed", async () => {
      vi.stubGlobal(
        "fetch",
        vi.fn(() =>
          Promise.resolve(
            new Response(
              JSON.stringify({
                models: [
                  {
                    key: "gpt-oss",
                    capabilities: {
                      reasoning: { allowed_options: ["low", "medium", "high"] },
                    },
                  },
                ],
              }),
            ),
          ),
        ),
      );
      await fetchLocalModels("lmstudio", "http://studio:1234/v1");
      vi.unstubAllGlobals();

      const config = chatAdapter.buildConfig("gpt-oss", "Max", {}, undefined, {
        ...extraParams,
        provider: "lmstudio",
        baseUrl: "http://studio:1234",
      });

      // The menu shows High for Max here, so High is sent, not xhigh.
      expect(config.providerOptions).toStrictEqual({
        lmstudio: { reasoningEffort: "high" },
      });
      expect(config.buildProviderOptions!("Off")).toStrictEqual({
        lmstudio: { reasoningEffort: "low" },
      });
    });

    describe("lookupContextLength", () => {
      it.each(["lmstudio", "ollama"])("reads %s's context length", (p) => {
        expect(buildForProvider(p).lookupContextLength).toBeTypeOf("function");
      });

      it("has none for a cloud provider", () => {
        expect(buildForProvider("openai").lookupContextLength).toBeUndefined();
      });

      it("clears a local orchestrator's for a cloud subagent preset", () => {
        const config = chatAdapter.buildConfig("m", "Off", {}, undefined, {
          ...extraParams,
          provider: "ollama",
          subagentPreset: {
            provider: "openai" as const,
            apiKey: "k",
            baseUrl: undefined,
            model: "gpt-5.2",
            thinking: "Off",
            smallModelMode: false,
          },
        });

        expect(config.subagentConfig).toHaveProperty(
          "lookupContextLength",
          undefined,
        );
      });
    });

    describe("subagentConfig from a subagent preset", () => {
      const subagentPreset = {
        provider: "openai" as const,
        apiKey: "worker-key",
        baseUrl: undefined,
        model: "gpt-5.2",
        thinking: "Max",
        smallModelMode: true,
      };

      it("builds the worker override from the resolved preset", () => {
        const config = chatAdapter.buildConfig("gpt-4o", "Off", {}, undefined, {
          ...extraParams,
          subagentPreset,
        });

        expect(config.subagentConfig?.model).toBe(mockModel);
        expect(config.subagentConfig?.smallModelMode).toBe(true);
        // The worker override uses the PRESET's model+thinking (gpt-5.2 / Max),
        // independent of the orchestrator's (gpt-4o / Off → no options).
        expect(config.providerOptions).toBeUndefined();
        expect(config.subagentConfig?.providerOptions).toStrictEqual({
          openai: { reasoningEffort: "xhigh", reasoningSummary: "auto" },
        });
        // The worker's buildProviderOptions rebuilds against the preset's model:
        // gpt-5.2 takes "none", so Off turns its reasoning off.
        expect(
          config.subagentConfig?.buildProviderOptions?.("Off"),
        ).toStrictEqual({
          openai: { reasoningEffort: "none", reasoningSummary: null },
        });
      });

      it("carries the preset's toolset onto the override", () => {
        const config = chatAdapter.buildConfig("gpt-4o", "Off", {}, undefined, {
          ...extraParams,
          subagentPreset: {
            ...subagentPreset,
            enabledTools: { "ppal-create-clip": true },
          },
        });

        expect(config.subagentConfig?.enabledTools).toStrictEqual({
          "ppal-create-clip": true,
        });
      });

      it("leaves the override toolset undefined when the preset saved none", () => {
        const config = chatAdapter.buildConfig("gpt-4o", "Off", {}, undefined, {
          ...extraParams,
          subagentPreset, // no enabledTools
        });

        expect(config.subagentConfig?.enabledTools).toBeUndefined();
      });

      it("carries the preset's notation onto the override", () => {
        const config = chatAdapter.buildConfig("gpt-4o", "Off", {}, undefined, {
          ...extraParams,
          subagentPreset: { ...subagentPreset, notation: "stark" as const },
        });

        expect(config.subagentConfig?.notation).toBe("stark");
      });

      it("omits the notation key entirely when the preset saved none", () => {
        const config = chatAdapter.buildConfig("gpt-4o", "Off", {}, undefined, {
          ...extraParams,
          subagentPreset, // no notation
        });

        // Absent, not undefined: buildWorkerConfig spreads the override, so a
        // present key would erase an inherited notation instead of leaving it.
        expect(config.subagentConfig).not.toHaveProperty("notation");
      });

      it("leaves subagentConfig undefined when no preset is chosen", () => {
        const config = chatAdapter.buildConfig(
          "gpt-4o",
          "Default",
          {},
          undefined,
          extraParams,
        );

        expect(config.subagentConfig).toBeUndefined();
      });

      it("falls back to inherit and warns when the worker model can't be built", () => {
        const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});

        // Only the worker model fails to build (e.g. custom provider with no
        // URL); the orchestrator's own model must still succeed.
        vi.mocked(createProviderModel).mockImplementation((_p, modelId) => {
          if (modelId === "broken-worker") {
            throw new Error("needs a URL");
          }

          return mockModel;
        });

        const config = chatAdapter.buildConfig(
          "gpt-4o",
          "Default",
          {},
          undefined,
          {
            ...extraParams,
            subagentPreset: { ...subagentPreset, model: "broken-worker" },
          },
        );

        expect(config.model).toBe(mockModel); // orchestrator unaffected
        expect(config.subagentConfig).toBeUndefined();
        expect(warnSpy).toHaveBeenCalledOnce();

        vi.mocked(createProviderModel).mockImplementation(() => mockModel);
        warnSpy.mockRestore();
      });

      it("warns with the thrown value when it isn't an Error", () => {
        const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});

        vi.mocked(createProviderModel).mockImplementation((_p, modelId) => {
          if (modelId === "broken-worker") {
            const notAnError: unknown = "no base URL";

            throw notAnError;
          }

          return mockModel;
        });

        const config = chatAdapter.buildConfig(
          "gpt-4o",
          "Default",
          {},
          undefined,
          {
            ...extraParams,
            subagentPreset: { ...subagentPreset, model: "broken-worker" },
          },
        );

        expect(config.subagentConfig).toBeUndefined();
        expect(warnSpy).toHaveBeenCalledWith(
          expect.stringContaining("current settings. no base URL"),
        );

        vi.mocked(createProviderModel).mockImplementation(() => mockModel);
        warnSpy.mockRestore();
      });
    });
  });

  describe("createErrorMessage", () => {
    it("creates formatted error message from chat history", () => {
      const history: ChatMessage[] = [
        { role: "user", content: "Hello" },
        { role: "assistant", content: "Hi" },
      ];
      const result = chatAdapter.createErrorMessage(
        new Error("API error"),
        history,
      );

      expect(result).toHaveLength(3);
      expect(result[2]!.role).toBe("model");
    });
  });

  describe("extractUserMessage", () => {
    it("returns trimmed content for user messages", () => {
      const msg: ChatMessage = { role: "user", content: "  Hello  " };

      expect(chatAdapter.extractUserMessage(msg)).toBe("Hello");
    });

    it("returns undefined for assistant messages", () => {
      const msg: ChatMessage = { role: "assistant", content: "Hi" };

      expect(chatAdapter.extractUserMessage(msg)).toBeUndefined();
    });
  });

  describe("extractUserImages", () => {
    it("returns a user message's attached images", () => {
      const images = [{ mediaType: "image/png", data: "AAA" }];
      const msg: ChatMessage = { role: "user", content: "Hi", images };

      expect(chatAdapter.extractUserImages(msg)).toStrictEqual(images);
    });

    it("returns undefined for assistant messages", () => {
      const msg: ChatMessage = { role: "assistant", content: "Hi" };

      expect(chatAdapter.extractUserImages(msg)).toBeUndefined();
    });
  });

  describe("createUserMessage", () => {
    it("creates a user message with the given text", () => {
      const msg = chatAdapter.createUserMessage("Hello");

      expect(msg).toStrictEqual({
        role: "user",
        content: "Hello",
        createdAt: expect.any(Number),
      });
    });

    it("carries attached images, and omits the key when there are none", () => {
      const images = [{ mediaType: "image/png", data: "AAA" }];

      expect(chatAdapter.createUserMessage("Hello", images)).toStrictEqual({
        role: "user",
        content: "Hello",
        createdAt: expect.any(Number),
        images,
      });
      expect(chatAdapter.createUserMessage("Hello", [])).toStrictEqual({
        role: "user",
        content: "Hello",
        createdAt: expect.any(Number),
      });
    });
  });

  describe("formatMessages", () => {
    it("delegates to formatChatMessages", () => {
      const history: ChatMessage[] = [
        { role: "user", content: "Hello" },
        { role: "assistant", content: "Hi" },
      ];
      const result = chatAdapter.formatMessages(history);

      expect(result).toHaveLength(2);
      expect(result[0]!.role).toBe("user");
      expect(result[1]!.role).toBe("model");
    });
  });

  describe("createCompactionSummary", () => {
    it("creates a flagged synthetic user message", () => {
      const msg = chatAdapter.createCompactionSummary("a summary");

      expect(msg).toStrictEqual({
        role: "user",
        content: "a summary",
        isCompactionSummary: true,
        createdAt: expect.any(Number),
      });
    });
  });
});
