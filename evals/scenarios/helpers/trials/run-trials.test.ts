// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { beforeEach, describe, expect, it, vi } from "vitest";
import { type ModelSpec } from "#evals/shared/parse-model-arg.ts";
import { toJsonResult } from "../json-results/result-conversion.ts";
import { type JsonEvalResult } from "../json-results/types.ts";
import { writeJsonResult } from "../json-results/writer.ts";
import {
  type SavedConversation,
  writeSavedConversation,
} from "#evals/conversations/saved-conversation.ts";
import { type RunEnv } from "../../run-env/run-env.ts";
import { runScenario } from "../../run-scenario.ts";
import { type EvalScenario, type EvalScenarioResult } from "../../types.ts";
import { runTrial, type RunContext } from "./run-trials.ts";

vi.mock(import("../../run-scenario.ts"), () => ({ runScenario: vi.fn() }));
vi.mock(import("../json-results/result-conversion.ts"), () => ({
  toJsonResult: vi.fn(
    (scenarioResult: EvalScenarioResult) =>
      ({
        result: scenarioResult.error == null ? "pass" : "error",
      }) as JsonEvalResult,
  ),
}));
vi.mock(import("../json-results/writer.ts"), () => ({
  writeJsonResult: vi.fn(),
  conversationFilePath: vi.fn(() => "/runs/r/conversations/s.json"),
}));
vi.mock(import("#evals/conversations/saved-conversation.ts"), () => ({
  writeSavedConversation: vi.fn(),
}));
vi.mock(import("../reporting/result-printer.ts"), () => ({
  printResultBlock: vi.fn(),
}));

const SPEC = { provider: "openai", model: "m" } as ModelSpec;
const RUN_ENV = {} as RunEnv;

const ctx = (repeatCount: number, save = false): RunContext => ({
  runId: "r",
  judgeOverride: SPEC,
  repeatCount,
  options: { save },
});

const scenario = (): EvalScenario => ({ id: "s" }) as EvalScenario;

describe("runTrial", () => {
  beforeEach(() => {
    vi.mocked(runScenario).mockReset();
    vi.mocked(runScenario).mockResolvedValue({} as EvalScenarioResult);
    vi.mocked(toJsonResult).mockClear();
    vi.mocked(writeJsonResult).mockClear();
    vi.mocked(writeSavedConversation).mockClear();
  });

  describe("saving the conversation", () => {
    const conversation = { version: 1 } as SavedConversation;

    /**
     * Run one trial whose JSON result is `outcome`.
     * @param outcome - The trial's result
     * @param save - Whether results are saved
     * @param savePassing - Whether passing trials' conversations are saved
     */
    async function runWith(
      outcome: JsonEvalResult["result"],
      save: boolean,
      savePassing?: boolean,
    ): Promise<void> {
      vi.mocked(runScenario).mockResolvedValue({
        conversation,
      } as EvalScenarioResult);
      vi.mocked(toJsonResult).mockReturnValueOnce({
        result: outcome,
      } as JsonEvalResult);
      vi.spyOn(console, "log").mockImplementation(() => undefined);

      await runTrial(
        scenario(),
        SPEC,
        RUN_ENV,
        "default",
        { ...ctx(1, save), options: { save, savePassing } },
        1,
        false,
      );
    }

    it("writes a failed trial's conversation", async () => {
      await runWith("fail", true);

      expect(writeSavedConversation).toHaveBeenCalledWith(
        "/runs/r/conversations/s.json",
        conversation,
      );
    });

    it("skips a passing trial", async () => {
      await runWith("pass", true);

      expect(writeSavedConversation).not.toHaveBeenCalled();
    });

    it("writes a passing trial's conversation under --save-passing", async () => {
      await runWith("pass", true, true);

      expect(writeSavedConversation).toHaveBeenCalledWith(
        "/runs/r/conversations/s.json",
        conversation,
      );
    });

    it("never writes a skipped trial's, even under --save-passing", async () => {
      await runWith("skipped", true, true);

      expect(writeSavedConversation).not.toHaveBeenCalled();
    });

    it("skips it under --no-save", async () => {
      await runWith("fail", false);

      expect(writeSavedConversation).not.toHaveBeenCalled();
    });
  });

  it.each([true, false])(
    "passes a Live Set already open (%s) on to the run",
    async (opened) => {
      await runTrial(scenario(), SPEC, RUN_ENV, "default", ctx(2), 1, opened);

      expect(vi.mocked(runScenario).mock.calls[0]?.[1].skipLiveSetOpen).toBe(
        opened,
      );
    },
  );

  it("skips the open under --skip-setup", async () => {
    await runTrial(
      scenario(),
      SPEC,
      RUN_ENV,
      "default",
      { ...ctx(1), options: { skipSetup: true } },
      1,
      false,
    );

    expect(vi.mocked(runScenario).mock.calls[0]?.[1].skipLiveSetOpen).toBe(
      true,
    );
  });

  it("hands the decider settings to the run", async () => {
    await runTrial(
      scenario(),
      SPEC,
      RUN_ENV,
      "default",
      { ...ctx(1), decider: { provider: "vercel", model: "jev-latest" } },
      1,
      false,
    );

    expect(vi.mocked(runScenario).mock.calls[0]?.[1].decider).toStrictEqual({
      provider: "vercel",
      model: "jev-latest",
    });
  });

  it("hands the model's thinking level to the run, and none to a model without one", async () => {
    const thinking = new Map([["openai/m", "high"]]);
    const other = { provider: "openai", model: "other" } as ModelSpec;

    await runTrial(
      scenario(),
      SPEC,
      RUN_ENV,
      "default",
      { ...ctx(1), thinking },
      1,
      false,
    );
    await runTrial(
      scenario(),
      other,
      RUN_ENV,
      "default",
      { ...ctx(1), thinking },
      1,
      false,
    );

    expect(vi.mocked(runScenario).mock.calls[0]?.[1].thinking).toBe("high");
    expect(vi.mocked(runScenario).mock.calls[1]?.[1].thinking).toBeUndefined();
  });

  it("numbers the trial when repeating", async () => {
    await runTrial(scenario(), SPEC, RUN_ENV, "default", ctx(3), 2, false);

    expect(vi.mocked(toJsonResult).mock.calls[0]?.[4]).toStrictEqual({
      trial: 2,
      totalTrials: 3,
    });
  });

  it("leaves a single run unnumbered", async () => {
    await runTrial(scenario(), SPEC, RUN_ENV, "default", ctx(1), 1, false);

    expect(vi.mocked(toJsonResult).mock.calls[0]?.[4]).toBeUndefined();
  });

  it("saves the result as soon as the trial finishes unless --no-save", async () => {
    await runTrial(
      scenario(),
      SPEC,
      RUN_ENV,
      "default",
      ctx(1, true),
      1,
      false,
    );
    await runTrial(
      scenario(),
      SPEC,
      RUN_ENV,
      "default",
      ctx(1, false),
      1,
      false,
    );

    expect(writeJsonResult).toHaveBeenCalledTimes(1);
  });
});
