// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  resetConfig,
  setConfig,
  useScratchConfig,
} from "#evals/shared/config.ts";
import { createEvalSession, type EvalSession } from "../eval-session.ts";
import { type RunEnv } from "../run-env/run-env.ts";
import { runScenario } from "../run-scenario.ts";
import {
  fetchLocalModelInfo,
  type LocalModelInfo,
} from "./local-model/local-model-info.ts";
import { runAllAssertions } from "../helpers/scenario-sections.ts";
import { type EvalProvider, type EvalScenario } from "../types.ts";

vi.mock(import("#evals/shared/config.ts"), () => ({
  setConfig: vi.fn(),
  resetConfig: vi.fn(),
  useScratchConfig: vi.fn(),
}));
vi.mock(import("../eval-session.ts"), () => ({
  createEvalSession: vi.fn(),
  getDefaultModel: vi.fn(() => "default-model"),
}));
vi.mock(import("../helpers/scenario-sections.ts"), () => ({
  runAllAssertions: vi.fn(),
}));
vi.mock(import("./clear-project-context-backup.ts"), () => ({
  clearProjectContextBackup: vi.fn(),
}));
vi.mock(import("./local-model/local-model-info.ts"), () => ({
  fetchLocalModelInfo: vi.fn(),
}));

const BUILD: LocalModelInfo = { variant: "qwen3.8:latest", quantization: "Q4" };
const SCENARIO = {
  id: "s",
  description: "d",
  liveSet: "test",
  messages: ["one"],
  assertions: [],
} as unknown as EvalScenario;

/**
 * Run the scenario with skipLiveSetOpen against a session whose one turn
 * returns the given reply.
 *
 * @param provider - Provider the run uses
 * @param error - Turn error the model server returns, if any
 * @param scenario - The scenario to run
 * @returns The scenario result
 */
function run(
  provider: EvalProvider,
  error?: string,
  scenario: EvalScenario = SCENARIO,
) {
  vi.mocked(createEvalSession).mockResolvedValue({
    sendMessage: vi.fn().mockResolvedValue({ text: "", toolCalls: [], error }),
    history: () => [{ role: "user", content: "one" }],
    close: vi.fn(),
  } as unknown as EvalSession);

  return runScenario(scenario, {
    provider,
    skipLiveSetOpen: true,
    runEnv: {} as RunEnv,
    envLabel: "default",
  });
}

describe("runScenario local model build", () => {
  beforeEach(() => {
    vi.spyOn(console, "log").mockImplementation(() => {});
    vi.mocked(setConfig).mockResolvedValue(undefined);
    vi.mocked(runAllAssertions).mockResolvedValue([]);
    vi.mocked(fetchLocalModelInfo).mockReset();
    vi.mocked(fetchLocalModelInfo).mockResolvedValue(BUILD);
  });

  it("records the build of a run that finished", async () => {
    const result = await run("local");

    expect(result.error).toBeUndefined();
    expect(result.localModel).toStrictEqual(BUILD);
  });

  it("runs the scenario in a scratch config folder, then resets", async () => {
    await run("local");

    expect(useScratchConfig).toHaveBeenCalledOnce();
    expect(resetConfig).toHaveBeenCalledOnce();
    expect(
      vi.mocked(useScratchConfig).mock.invocationCallOrder[0],
    ).toBeLessThan(
      vi.mocked(resetConfig).mock.invocationCallOrder[0] as number,
    );
  });

  it("records the build of a run that errored", async () => {
    const result = await run("local", "Cannot connect to API: socket hang up");

    expect(result.error).toContain("Cannot connect to API");
    expect(result.localModel).toStrictEqual(BUILD);
    expect(fetchLocalModelInfo).toHaveBeenCalledWith("default-model");
  });

  it("keeps the run's own error when the build lookup throws", async () => {
    vi.mocked(fetchLocalModelInfo).mockRejectedValue(new Error("lookup died"));

    const result = await run("local", "Cannot connect to API: socket hang up");

    expect(result.error).toContain("Cannot connect to API");
    expect(result).not.toHaveProperty("localModel");
  });

  it("looks up no build for a hosted provider", async () => {
    const result = await run("openai", "Bad gateway (HTTP 502)");

    expect(fetchLocalModelInfo).not.toHaveBeenCalled();
    expect(result).not.toHaveProperty("localModel");
  });

  it("names the scenario, so a resume can answer its tools the same", async () => {
    const result = await run("local");

    expect(result.conversation?.scenarioId).toBe("s");
  });

  it.each([undefined, true])(
    "passes the scenario's sampleAudio (%s) to the session and the saved conversation",
    async (sampleAudio) => {
      const result = await run("local", undefined, {
        ...SCENARIO,
        ...(sampleAudio != null && { sampleAudio }),
      });

      expect(
        vi.mocked(createEvalSession).mock.calls.at(-1)?.[0].sampleAudio,
      ).toBe(sampleAudio === true);
      expect(result.conversation?.sampleAudio).toBe(sampleAudio);
    },
  );

  it("saves no instructions as empty, not as the default", async () => {
    const result = await run("local", undefined, {
      ...SCENARIO,
      instructions: null,
    });

    expect(result.conversation?.instructions).toBe("");
  });

  it("saves the instructions the run used", async () => {
    const result = await run("local");

    expect(result.conversation?.instructions).toBeTruthy();
  });
});

describe("runScenario agent-CLI conversation", () => {
  const AGENT_SESSION = { sessionId: "abc", sessionDir: "/tmp/ppal-codex-x" };

  /**
   * Run the scenario on a session that keeps its own conversation.
   *
   * @param scenario - The scenario to run
   * @returns The scenario result
   */
  function runAgent(scenario: EvalScenario = SCENARIO) {
    vi.mocked(createEvalSession).mockResolvedValue({
      sendMessage: vi.fn().mockResolvedValue({ text: "", toolCalls: [] }),
      agentSession: () => AGENT_SESSION,
      close: vi.fn(),
    } as unknown as EvalSession);

    return runScenario(scenario, {
      provider: "codex-code",
      skipLiveSetOpen: true,
      runEnv: {} as RunEnv,
      envLabel: "default",
    });
  }

  it("saves the CLI's session instead of messages", async () => {
    const { conversation } = await runAgent();

    expect(conversation?.agentSession).toStrictEqual(AGENT_SESSION);
    expect(conversation).not.toHaveProperty("messages");
  });

  it("saves no instructions, so a resume uses the CLI's own prompt", async () => {
    const { conversation } = await runAgent({
      ...SCENARIO,
      instructions: null,
    });

    expect(conversation).not.toHaveProperty("instructions");
  });
});
