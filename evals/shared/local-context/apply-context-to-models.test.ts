// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { Command } from "commander";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  applyContextOrExit,
  applyContextToModels,
} from "./apply-context-to-models.ts";
import { type ModelSpec } from "#evals/shared/parse-model-arg.ts";
import { detectLocalServer } from "#webui/chat/sdk/provider/local-model/context-size/local-server-request.ts";
import { ensureLmStudioContext } from "#webui/chat/sdk/provider/local-model/context-size/lm-studio-context.ts";
import { createOllamaContextModel } from "#webui/chat/sdk/provider/local-model/context-size/ollama-context.ts";

vi.mock(
  import("#webui/chat/sdk/provider/local-model/context-size/local-server-request.ts"),
  () => ({
    detectLocalServer: vi.fn(async () => "ollama" as const),
    // Stands in for the call function, so a test can see what it was made for.
    localServerCall: vi.fn(
      (name: string, root: string) => `${name} ${root}` as never,
    ),
  }),
);
vi.mock(
  import("#webui/chat/sdk/provider/local-model/context-size/ollama-context.ts"),
  () => ({
    createOllamaContextModel: vi.fn(
      async (_call: unknown, model: string, tokens: number) =>
        `${model}-ctx${tokens}`,
    ),
    readOllamaMaxContext: vi.fn(),
  }),
);
vi.mock(
  import("#webui/chat/sdk/provider/local-model/context-size/lm-studio-context.ts"),
  () => ({
    ensureLmStudioContext: vi.fn(async (_call: unknown, model: string) => ({
      instanceId: `${model}:2`,
      loaded: true,
      reloaded: true,
    })),
  }),
);

const BASE = "http://localhost:11434/v1";
const ROOT = "http://localhost:11434";
const LOCAL_A: ModelSpec = { provider: "local", model: "lfm2.5" };
const LOCAL_B: ModelSpec = { provider: "local", model: "qwen3.8:q4" };
const GEMINI: ModelSpec = { provider: "google", model: "gemini-3.8-flash" };

describe("applyContextToModels on Ollama", () => {
  beforeEach(() => {
    vi.mocked(createOllamaContextModel).mockClear();
    vi.mocked(detectLocalServer).mockResolvedValue("ollama");
  });

  it("renames local models and leaves the others", async () => {
    await expect(
      applyContextToModels([GEMINI, LOCAL_A, LOCAL_B], 65536, BASE),
    ).resolves.toStrictEqual([
      GEMINI,
      { provider: "local", model: "lfm2.5-ctx65536" },
      { provider: "local", model: "qwen3.8:q4-ctx65536" },
    ]);
    expect(detectLocalServer).toHaveBeenLastCalledWith(ROOT);
    expect(createOllamaContextModel).toHaveBeenCalledWith(
      `Ollama ${ROOT}`,
      "lfm2.5",
      65536,
      "lfm2.5-ctx65536",
    );
  });

  it("creates one copy for a model listed twice", async () => {
    await applyContextToModels([LOCAL_A, LOCAL_A], 8192, BASE);

    expect(createOllamaContextModel).toHaveBeenCalledTimes(1);
  });

  it("surfaces the second model's failure after the first succeeded", async () => {
    vi.mocked(createOllamaContextModel)
      .mockResolvedValueOnce("lfm2.5-ctx1")
      .mockRejectedValueOnce(new Error("create failed"));

    await expect(
      applyContextToModels([LOCAL_A, LOCAL_B], 1, BASE),
    ).rejects.toThrow("create failed");
    expect(createOllamaContextModel).toHaveBeenCalledTimes(2);
  });

  it("refuses a run with no local model, without calling the server", async () => {
    await expect(applyContextToModels([GEMINI], 65536, BASE)).rejects.toThrow(
      "--context needs a local/... model; it only applies to local models.",
    );
    expect(detectLocalServer).not.toHaveBeenCalled();
  });

  it("surfaces a server that is neither Ollama nor LM Studio", async () => {
    vi.mocked(detectLocalServer).mockRejectedValueOnce(
      new Error("The server at x is neither Ollama nor LM Studio."),
    );

    await expect(applyContextToModels([LOCAL_A], 4096, BASE)).rejects.toThrow(
      "neither Ollama nor LM Studio",
    );
    expect(createOllamaContextModel).not.toHaveBeenCalled();
  });
});

describe("applyContextToModels on LM Studio", () => {
  const LM_BASE = "http://localhost:1234/v1";

  beforeEach(() => {
    vi.mocked(ensureLmStudioContext).mockClear();
    vi.mocked(detectLocalServer).mockResolvedValue("lmstudio");
  });

  it("runs each local model against its instance and says it reloaded", async () => {
    const log = vi.fn();

    await expect(
      applyContextToModels([GEMINI, LOCAL_A], 65536, LM_BASE, log),
    ).resolves.toStrictEqual([
      GEMINI,
      { provider: "local", model: "lfm2.5:2" },
    ]);
    expect(ensureLmStudioContext).toHaveBeenCalledWith(
      "LM Studio http://localhost:1234",
      "lfm2.5",
      65536,
    );
    expect(log).toHaveBeenCalledExactlyOnceWith(
      "Reloaded lfm2.5 in LM Studio at 65536 tokens (lfm2.5:2).",
    );
  });

  it("says it loaded, not reloaded, when nothing was loaded before", async () => {
    vi.mocked(ensureLmStudioContext).mockResolvedValueOnce({
      instanceId: "lfm2.5",
      loaded: true,
      reloaded: false,
    });

    const log = vi.fn();

    await applyContextToModels([LOCAL_A], 4096, LM_BASE, log);

    expect(log).toHaveBeenCalledExactlyOnceWith(
      "Loaded lfm2.5 in LM Studio at 4096 tokens (lfm2.5).",
    );
  });

  it("says nothing when an instance was already at the size", async () => {
    vi.mocked(ensureLmStudioContext).mockResolvedValueOnce({
      instanceId: "lfm2.5",
      loaded: false,
      reloaded: false,
    });

    const log = vi.fn();

    await applyContextToModels([LOCAL_A], 4096, LM_BASE, log);

    expect(log).not.toHaveBeenCalled();
  });

  it("sets up a model listed twice once", async () => {
    await applyContextToModels([LOCAL_A, LOCAL_A], 4096, LM_BASE, vi.fn());

    expect(ensureLmStudioContext).toHaveBeenCalledTimes(1);
  });

  it("logs to stderr by default", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});

    await applyContextToModels([LOCAL_A], 4096, LM_BASE);

    expect(error).toHaveBeenCalledWith(expect.stringContaining("Reloaded"));
    error.mockRestore();
  });

  it("surfaces an over-maximum refusal", async () => {
    vi.mocked(ensureLmStudioContext).mockRejectedValueOnce(
      new Error('99 tokens is more than "lfm2.5" supports (8).'),
    );

    await expect(
      applyContextToModels([LOCAL_A], 99, LM_BASE, vi.fn()),
    ).rejects.toThrow("supports (8)");
  });
});

describe("applyContextOrExit", () => {
  beforeEach(() => {
    vi.mocked(detectLocalServer).mockResolvedValue("ollama");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  function quietProgram(): Command {
    return new Command().exitOverride().configureOutput({
      writeErr: () => undefined,
    });
  }

  it("uses LOCAL_BASE_URL when set, else the default", async () => {
    vi.stubEnv("LOCAL_BASE_URL", "http://box:1234/v1");
    await applyContextOrExit(quietProgram(), [LOCAL_A], 4096);

    expect(createOllamaContextModel).toHaveBeenLastCalledWith(
      "Ollama http://box:1234",
      "lfm2.5",
      4096,
      "lfm2.5-ctx4096",
    );

    vi.stubEnv("LOCAL_BASE_URL", undefined);
    await applyContextOrExit(quietProgram(), [LOCAL_A], 4096);

    expect(createOllamaContextModel).toHaveBeenLastCalledWith(
      `Ollama ${ROOT}`,
      "lfm2.5",
      4096,
      "lfm2.5-ctx4096",
    );
  });

  it("surfaces an error from setting up the model as a usage error", async () => {
    vi.mocked(createOllamaContextModel).mockRejectedValueOnce(
      new Error('Model "lfm2.5" not found'),
    );

    await expect(
      applyContextOrExit(quietProgram(), [LOCAL_A], 4096),
    ).rejects.toThrow('Model "lfm2.5" not found');
  });

  it("reports a failure as a usage error", async () => {
    await expect(
      applyContextOrExit(quietProgram(), [GEMINI], 4096),
    ).rejects.toThrow("--context needs a local/... model");
  });
});
