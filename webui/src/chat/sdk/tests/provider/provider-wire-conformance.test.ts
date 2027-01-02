// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { getModelCapabilities } from "@ai-sdk/anthropic/internal";
import { streamText } from "ai";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetOllamaThinkingCache } from "#webui/chat/sdk/provider/local-model/ollama-thinking";
import { resetOpenRouterReasoningCache } from "#webui/chat/sdk/provider/openrouter-reasoning";
import { createProviderModel } from "#webui/chat/sdk/provider/provider-factories";
import { buildProviderOptions } from "#webui/chat/sdk/provider/provider-options";
import { isAlwaysOnThinkingModel } from "#webui/chat/sdk/provider/thinking-effort";
import { PROVIDER_MODELS } from "#webui/lib/constants/models";
import { type Provider } from "#webui/types/settings";

// These run the real webui option builders, provider factories and AI SDK
// providers, and stub only `fetch`. The request each provider would receive
// is checked against what that provider accepts, so a field the SDK drops or
// a value the API refuses fails here instead of in front of a user.

const LEVELS = ["Default", "Max", "Off"];

type Body = Record<string, unknown> & {
  thinking?: { type?: string };
  output_config?: { effort?: string };
  reasoning?: { effort?: string; summary?: string };
  reasoning_effort?: string;
  generationConfig?: { thinkingConfig?: unknown };
};

// Stand-in for OpenRouter's public model list (the Off lookup fetches it).
const OPENROUTER_LIST = {
  data: [
    { id: "anthropic/claude-sonnet-5.5", reasoning: { mandatory: true } },
    { id: "google/gemini-3.8-flash", reasoning: { mandatory: true } },
    {
      id: "~deepseek/deepseek-flash-latest",
      reasoning: { mandatory: false },
    },
    { id: "moonshotai/kimi-k3.1-pro", reasoning: { mandatory: false } },
    { id: "qwen/qwen3.8-max-prime", reasoning: { mandatory: true } },
    { id: "~z-ai/glm-latest:free", reasoning: { mandatory: true } },
  ],
};

/**
 * Model ids the chat UI offers for a provider, minus voice and free text.
 * @param provider - Provider id
 * @returns Preset model ids
 */
function presetModels(provider: Provider): string[] {
  return (PROVIDER_MODELS[provider] ?? [])
    .filter((m) => m.kind !== "realtime" && m.value !== "OTHER")
    .map((m) => m.value);
}

/**
 * Build one request through the real SDK and return its wire body.
 * @param provider - Provider id
 * @param model - Model id
 * @param providerOptions - Options from `buildProviderOptions`
 * @param capabilities - What Ollama's `/api/show` lists; it fails when omitted
 * @returns The JSON body the provider would have received
 */
async function wireBody(
  provider: Provider,
  model: string,
  providerOptions: ReturnType<typeof buildProviderOptions>,
  capabilities?: string[],
): Promise<Body> {
  let body: Body = {};

  vi.stubGlobal(
    "fetch",
    vi.fn((url: unknown, init?: RequestInit) => {
      if (url === "https://openrouter.ai/api/v1/models") {
        return Promise.resolve(Response.json(OPENROUTER_LIST));
      }

      if (capabilities && String(url).endsWith("/api/show")) {
        return Promise.resolve(Response.json({ capabilities }));
      }

      body = JSON.parse(init?.body as string) as Body;

      return Promise.resolve(new Response("{}", { status: 500 }));
    }),
  );

  const result = streamText({
    model: createProviderModel(provider, model, "test-key"),
    maxRetries: 0,
    messages: [{ role: "user", content: "hi" }],
    providerOptions,
    onError: () => {},
  });

  for await (const _ of result.stream) {
    /* consume */
  }

  return body;
}

describe("provider wire conformance", () => {
  beforeEach(() => {
    resetOpenRouterReasoningCache();
    resetOllamaThinkingCache();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  describe.each(presetModels("anthropic"))("anthropic %s", (model) => {
    const caps = getModelCapabilities(model);

    it.each(LEVELS)(
      "sends a thinking type the model accepts (%s)",
      async (level) => {
        const body = await wireBody(
          "anthropic",
          model,
          buildProviderOptions("anthropic", level, model),
        );
        const refused = [
          caps.rejectsThinkingDisabled && "disabled",
          caps.rejectsBudgetThinking && "enabled",
          !caps.supportsBetweenToolsThinking && "between_tools",
        ];

        expect(caps.isKnownModel).toBe(true);
        expect(refused).not.toContain(body.thinking?.type);
      },
    );

    it("sends adaptive thinking with no effort at Default", async () => {
      const body = await wireBody(
        "anthropic",
        model,
        buildProviderOptions("anthropic", "Default", model),
      );

      expect(body.thinking?.type).toBe("adaptive");
      expect(body.output_config?.effort).toBeUndefined();
    });

    it("sends adaptive thinking at the Max effort", async () => {
      const body = await wireBody(
        "anthropic",
        model,
        buildProviderOptions("anthropic", "Max", model),
      );

      expect(body.thinking?.type).toBe("adaptive");
      expect(body.output_config?.effort).toBe("max");
    });
  });

  describe("anthropic thinking Off", () => {
    // The 5.6 ids aren't presets.
    const models = [
      ...presetModels("anthropic"),
      "claude-opus-5-6",
      "claude-sonnet-5-6",
    ];
    const offBody = (model: string): Promise<Body> =>
      wireBody(
        "anthropic",
        model,
        buildProviderOptions("anthropic", "Off", model),
      );

    it.each(models.filter((model) => isAlwaysOnThinkingModel(model)))(
      "asks always-on %s for the lowest effort, without turning thinking off",
      async (model) => {
        const body = await offBody(model);

        // The SDK fills in adaptive thinking for the 5.6 models.
        expect([undefined, "adaptive"]).toContain(body.thinking?.type);
        expect(body.output_config?.effort).toBe("low");
      },
    );

    it.each(models.filter((model) => !isAlwaysOnThinkingModel(model)))(
      "asks %s for no effort",
      async (model) => {
        const body = await offBody(model);

        expect(body.output_config?.effort).toBeUndefined();
      },
    );
  });

  describe.each(presetModels("openai"))("openai %s", (model) => {
    it.each(LEVELS)(
      "keeps the reasoning effort we chose (%s)",
      async (level) => {
        const options = buildProviderOptions("openai", level, model);
        const wanted = options?.openai?.reasoningEffort;
        const body = await wireBody("openai", model, options);

        // The SDK drops an effort the model doesn't list; the model then runs
        // at its default, so "Off" would silently reason at medium.
        expect(body.reasoning?.effort).toBe(wanted);
      },
    );

    it("asks for a reasoning summary with no effort at Default", async () => {
      const body = await wireBody(
        "openai",
        model,
        buildProviderOptions("openai", "Default", model),
      );

      expect(body.reasoning).toStrictEqual({ summary: "auto" });
    });

    it("asks for no reasoning summary when Off", async () => {
      const body = await wireBody(
        "openai",
        model,
        buildProviderOptions("openai", "Off", model),
      );

      expect(body.reasoning?.summary).toBeUndefined();
    });
  });

  describe.each(presetModels("vercel").filter((m) => m.startsWith("openai/")))(
    "vercel %s",
    (model) => {
      it.each(LEVELS)(
        "sends an effort the OpenAI provider keeps (%s)",
        async (level) => {
          const options = buildProviderOptions("vercel", level, model);
          const wanted = options?.openai?.reasoningEffort;
          const body = await wireBody(
            "openai",
            model.slice("openai/".length),
            options,
          );

          expect(body.reasoning?.effort).toBe(wanted);
        },
      );
    },
  );

  describe.each(
    presetModels("vercel").filter((m) => m.startsWith("anthropic/")),
  )("vercel %s", (model) => {
    it("matches the direct route's effort when Off", async () => {
      const options = buildProviderOptions("vercel", "Off", model);
      const id = model.slice("anthropic/".length);
      const direct = await wireBody(
        "anthropic",
        id,
        buildProviderOptions("anthropic", "Off", id),
      );
      const effort = (options?.anthropic as { effort?: string } | undefined)
        ?.effort;

      expect(effort).toBe(direct.output_config?.effort);
    });
  });

  describe.each(presetModels("openrouter"))("openrouter %s", (model) => {
    it.each(["Default", "Max"])(
      "keeps the reasoning effort we chose (%s)",
      async (level) => {
        const options = buildProviderOptions("openrouter", level, model);
        const reasoning = options?.openrouter?.reasoning as
          | { effort?: string }
          | undefined;
        const body = await wireBody("openrouter", model, options);

        expect(body.reasoning?.effort).toBe(reasoning?.effort);
      },
    );

    it("enables reasoning with no effort at Default", async () => {
      const body = await wireBody(
        "openrouter",
        model,
        buildProviderOptions("openrouter", "Default", model),
      );

      expect(body.reasoning).toStrictEqual({ enabled: true });
    });
  });

  describe.each([
    ["~deepseek/deepseek-flash-latest", "none"],
    ["moonshotai/kimi-k3.1-pro", "none"],
    ["anthropic/claude-sonnet-5.5", "low"],
    ["google/gemini-3.8-flash", "low"],
    ["qwen/qwen3.8-max-prime", "low"],
    ["~z-ai/glm-latest:free", "low"],
    ["qwen/qwen3.8-max", undefined],
  ])("openrouter Off for %s", (model, effort) => {
    it("sends the effort the model accepts, or none for an unlisted model", async () => {
      const body = await wireBody(
        "openrouter",
        model,
        buildProviderOptions("openrouter", "Off", model),
      );

      expect(body.reasoning?.effort).toBe(effort);
    });
  });

  describe.each(presetModels("ollama"))("ollama %s", (model) => {
    it.each([
      ["Default", undefined],
      ["Max", undefined],
      ["Off", "none"],
    ])("sends reasoning_effort for %s", async (level, effort) => {
      const body = await wireBody(
        "ollama",
        model,
        buildProviderOptions("ollama", level, model),
      );

      expect(body.reasoning_effort).toBe(effort);
    });

    it.each([
      ["Default", undefined],
      ["Max", "high"],
      ["Off", "none"],
    ])(
      "sends reasoning_effort for %s when the model thinks",
      async (level, effort) => {
        const body = await wireBody(
          "ollama",
          model,
          buildProviderOptions("ollama", level, model),
          ["completion", "thinking"],
        );

        expect(body.reasoning_effort).toBe(effort);
      },
    );
  });

  describe.each(presetModels("gemini"))("gemini %s", (model) => {
    it.each(LEVELS)(
      "keeps the thinking config we chose (%s)",
      async (level) => {
        const options = buildProviderOptions("gemini", level, model);
        const body = await wireBody("gemini", model, options);

        expect(body.generationConfig?.thinkingConfig).toStrictEqual(
          options?.google?.thinkingConfig,
        );
      },
    );
  });

  describe.each([
    ["gemini-3.8-flash", { thinkingLevel: "low" }],
    ["gemini-4-neon", { thinkingLevel: "low" }],
    // Off is a model's lowest level when it can't stop thinking.
    ["gemini-3.5-flash-lite", { thinkingLevel: "minimal" }],
    ["gemini-2.5-flash", { thinkingBudget: 0 }],
    ["gemini-2.5-flash-lite", { thinkingBudget: 0 }],
    ["gemini-2.5-pro", undefined],
  ])("gemini Off for %s", (model, thinkingConfig) => {
    it("sends the config the model accepts", async () => {
      const body = await wireBody(
        "gemini",
        model,
        buildProviderOptions("gemini", "Off", model),
      );

      expect(body.generationConfig?.thinkingConfig).toStrictEqual(
        thinkingConfig,
      );
    });
  });
});
