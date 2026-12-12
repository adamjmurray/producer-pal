// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { beforeEach, describe, expect, it, vi } from "vitest";
import { fetchLocalModelInfo } from "#evals/scenarios/run-scenario/local-model/local-model-info.ts";
import { localContextLength } from "./local-context-length.ts";

vi.mock(
  import("#evals/scenarios/run-scenario/local-model/local-model-info.ts"),
  () => ({ fetchLocalModelInfo: vi.fn() }),
);

describe("localContextLength", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("reads the loaded context length of a local model", async () => {
    vi.mocked(fetchLocalModelInfo).mockResolvedValue({
      variant: "m",
      contextLength: 32768,
    });

    expect(await localContextLength("local", "m", undefined)).toBe(32768);
    expect(fetchLocalModelInfo).toHaveBeenCalledWith("m");
  });

  it("looks nothing up for a hosted provider or an explicit cap", async () => {
    expect(
      await localContextLength("anthropic", "m", undefined),
    ).toBeUndefined();
    expect(await localContextLength("local", "m", 500)).toBeUndefined();
    expect(fetchLocalModelInfo).not.toHaveBeenCalled();
  });

  it("is undefined when the server doesn't say, or the lookup throws", async () => {
    vi.mocked(fetchLocalModelInfo).mockResolvedValueOnce(undefined);
    expect(await localContextLength("local", "m", undefined)).toBeUndefined();

    vi.mocked(fetchLocalModelInfo).mockRejectedValueOnce(new Error("down"));
    expect(await localContextLength("local", "m", undefined)).toBeUndefined();
  });
});
