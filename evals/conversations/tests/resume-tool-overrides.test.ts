// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { beforeEach, describe, expect, it, vi } from "vitest";
import { allScenarios } from "#evals/scenarios/load-scenarios/all-scenarios.ts";
import { startToolOverrideProxy } from "#evals/scenarios/run-scenario/tool-override-proxy.ts";
import { type EvalScenario } from "#evals/scenarios/types.ts";
import { type SavedConversation } from "../saved-conversation.ts";
import { startResumeToolOverrides } from "../resume-tool-overrides.ts";

vi.mock(import("#evals/scenarios/load-scenarios/all-scenarios.ts"), () => ({
  allScenarios: [] as EvalScenario[],
}));
vi.mock(import("#evals/scenarios/run-scenario/tool-override-proxy.ts"), () => ({
  startToolOverrideProxy: vi.fn(),
}));

const OVERRIDES = { "ppal-connect": () => [{ type: "text", text: "canned" }] };
const PROXY = { url: "http://127.0.0.1:5555/mcp", close: vi.fn() };

const saved = (extra: Partial<SavedConversation> = {}): SavedConversation => ({
  version: 1,
  provider: "local",
  model: "m",
  scenarioId: "with-overrides",
  config: { smallModelMode: true },
  messages: [],
  ...extra,
});

describe("startResumeToolOverrides", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    allScenarios.length = 0;
    allScenarios.push(
      { id: "with-overrides", toolOverrides: OVERRIDES } as never,
      { id: "plain" } as never,
    );
    vi.mocked(startToolOverrideProxy).mockResolvedValue(PROXY);
  });

  it("starts the scenario's proxy, as the trial's run was", async () => {
    expect(await startResumeToolOverrides(saved())).toBe(PROXY);
    expect(startToolOverrideProxy).toHaveBeenCalledWith(
      expect.stringContaining("/mcp"),
      OVERRIDES,
      true,
    );
  });

  it("starts nothing for a scenario without overrides", async () => {
    expect(
      await startResumeToolOverrides(saved({ scenarioId: "plain" })),
    ).toBeNull();
    expect(startToolOverrideProxy).not.toHaveBeenCalled();
  });

  it("starts nothing for a file that names no scenario", async () => {
    expect(
      await startResumeToolOverrides(saved({ scenarioId: undefined })),
    ).toBeNull();
  });

  it("warns about a scenario that no longer exists", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});

    expect(
      await startResumeToolOverrides(saved({ scenarioId: "gone" })),
    ).toBeNull();
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('"gone"'));
    expect(startToolOverrideProxy).not.toHaveBeenCalled();
  });
});
