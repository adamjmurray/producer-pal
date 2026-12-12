// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it, vi } from "vitest";
import { stubLocalServer } from "./local-server-stub.ts";
import { fetchLocalModelInfo } from "../local-model-info.ts";
import { fetchUnslothModelInfo } from "../unsloth-model-info.ts";

const BASE = "http://127.0.0.1:8888/v1";

// Shape copied from a real Unsloth Studio `/v1/models` response
const LOADED = {
  id: "unsloth/Qwen4-35B-A3B-GGUF",
  object: "model",
  owned_by: "unsloth-studio",
  quant: "UD-Q8_K_XL",
  context_length: 262144,
  max_context_length: 1048576,
  loaded: true,
  status: { value: "loaded" },
};

const UNLOADED = {
  id: "lmstudio-community/Qwen3.8-27B-GGUF",
  object: "model",
  owned_by: "unsloth-studio",
  quant: "Q8_0",
  loaded: false,
};

describe("fetchUnslothModelInfo", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("describes the loaded model, matching its id case-insensitively", async () => {
    stubLocalServer({ "/v1/models": { data: [UNLOADED, LOADED] } });

    expect(
      await fetchUnslothModelInfo("unsloth/qwen4-35b-a3b-gguf", BASE),
    ).toStrictEqual({
      variant: "unsloth/Qwen4-35B-A3B-GGUF@UD-Q8_K_XL",
      quantization: "UD-Q8_K_XL",
      contextLength: 262144,
    });
  });

  it("leaves out a missing quant and context length", async () => {
    stubLocalServer({
      "/v1/models": {
        data: [{ ...LOADED, quant: undefined, context_length: undefined }],
      },
    });

    expect(
      await fetchUnslothModelInfo("unsloth/Qwen4-35B-A3B-GGUF", BASE),
    ).toStrictEqual({ variant: "unsloth/Qwen4-35B-A3B-GGUF" });
  });

  it("skips a model that isn't loaded, and another server's listing", async () => {
    stubLocalServer({
      "/v1/models": {
        data: [
          UNLOADED,
          { id: LOADED.id, object: "model", owned_by: "organization_owner" },
        ],
      },
    });

    expect(await fetchUnslothModelInfo(UNLOADED.id, BASE)).toBeUndefined();
    expect(await fetchUnslothModelInfo(LOADED.id, BASE)).toBeUndefined();
  });

  it("sends the Unsloth key when LOCAL_API_KEY is unset", async () => {
    vi.stubEnv("LOCAL_API_KEY", "");
    vi.stubEnv("UNSLOTH_LOCAL_API_KEY", "sk-unsloth-test");
    const fetchMock = stubLocalServer({ "/v1/models": { data: [LOADED] } });

    await fetchUnslothModelInfo(LOADED.id, BASE);

    expect(fetchMock.mock.calls[0]?.[1]?.headers).toStrictEqual({
      Authorization: "Bearer sk-unsloth-test",
    });
  });

  it("keeps the Unsloth key from any other server", async () => {
    vi.stubEnv("LOCAL_API_KEY", "");
    vi.stubEnv("UNSLOTH_LOCAL_API_KEY", "sk-unsloth-test");
    const fetchMock = stubLocalServer({ "/v1/models": { data: [LOADED] } });

    await fetchUnslothModelInfo(LOADED.id, "http://192.168.1.20:1234/v1");

    expect(fetchMock.mock.calls[0]?.[1]?.headers).toStrictEqual({
      Authorization: "Bearer local",
    });
  });

  it("is what fetchLocalModelInfo falls back to after LM Studio and Ollama", async () => {
    stubLocalServer({ "/v1/models": { data: [LOADED] } });

    expect(await fetchLocalModelInfo(LOADED.id, BASE)).toStrictEqual({
      variant: "unsloth/Qwen4-35B-A3B-GGUF@UD-Q8_K_XL",
      quantization: "UD-Q8_K_XL",
      contextLength: 262144,
    });
  });
});
