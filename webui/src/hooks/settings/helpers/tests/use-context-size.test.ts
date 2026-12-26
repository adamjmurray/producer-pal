// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

/**
 * @vitest-environment happy-dom
 */
import { act, renderHook } from "@testing-library/preact";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  type ContextPlan,
  planContextSize,
} from "#webui/chat/sdk/provider/local-model/context-size/plan-context-size";
import { useContextSize } from "#webui/hooks/settings/helpers/use-context-size";
import { notifyLocalModelsChanged } from "#webui/hooks/settings/helpers/use-local-models";

vi.mock(
  import("#webui/chat/sdk/provider/local-model/context-size/plan-context-size"),
  () => ({ planContextSize: vi.fn() }),
);
vi.mock(import("#webui/hooks/settings/helpers/use-local-models"), () => ({
  notifyLocalModelsChanged: vi.fn(),
  useLocalModels: vi.fn(),
}));

const record = vi.fn();

function setup(initialModel = "qwen3") {
  return renderHook(
    ({ model }) => useContextSize("lmstudio", "http://x", model, record),
    { initialProps: { model: initialModel } },
  );
}

/** A plan whose run can be held open */
function heldPlan(confirm?: string) {
  let finish: (message: string) => void = () => {};
  let fail: (error: Error) => void = () => {};
  const steps: ((m: string) => void)[] = [];
  const plan: ContextPlan = {
    kind: "action",
    ...(confirm != null && { confirm: { text: confirm, button: "Reload" } }),
    start: "Starting...",
    run: (onStep) => {
      steps.push(onStep);

      return new Promise<string>((resolve, reject) => {
        finish = resolve;
        fail = reject;
      });
    },
  };

  return {
    plan,
    steps,
    finish: (m: string) => finish(m),
    fail: (e: Error) => fail(e),
  };
}

/** The run finished, and 65536 was recorded for qwen3. */
function expectLoaded(phase: unknown): void {
  expect(phase).toStrictEqual({ step: "done", text: "Loaded." });
  expect(record).toHaveBeenCalledWith("qwen3", 65536);
}

/** Apply 65536 against a plan whose run is held open. */
async function applyHeld(confirm?: string, model = "qwen3") {
  const held = heldPlan(confirm);

  vi.mocked(planContextSize).mockResolvedValue(held.plan);

  const hook = setup(model);

  await act(async () => hook.result.current.apply("65536"));

  return { ...hook, held };
}

describe("useContextSize", () => {
  beforeEach(() => {
    vi.mocked(planContextSize).mockReset();
    vi.mocked(notifyLocalModelsChanged).mockClear();
    record.mockClear();
  });

  it("clears the size for an empty entry, without calling the server", async () => {
    const { result } = setup();

    await act(() => result.current.apply("  "));

    expect(record).toHaveBeenCalledWith("qwen3", undefined);
    expect(result.current.phase).toStrictEqual({
      step: "done",
      text: "Using the server's own size.",
    });
    expect(planContextSize).not.toHaveBeenCalled();
  });

  it.each(["64k", "-5", "1.5", "99999999999999999999", "abc"])(
    "refuses %s as a size",
    async (typed) => {
      const { result } = setup();

      await act(() => result.current.apply(typed));

      expect(result.current.phase).toStrictEqual({
        step: "error",
        text: "Enter a whole number of tokens, e.g. 65536.",
      });
      expect(planContextSize).not.toHaveBeenCalled();
    },
  );

  it("refuses zero", async () => {
    const { result } = setup();

    await act(() => result.current.apply("0"));

    expect(result.current.phase).toStrictEqual({
      step: "error",
      text: "The size must be at least 1.",
    });
  });

  it("runs with progress and records the size when nothing needs asking", async () => {
    const { result, held } = await applyHeld();

    expect(planContextSize).toHaveBeenCalledWith(
      "lmstudio",
      "http://x",
      "qwen3",
      65536,
    );
    expect(result.current.phase).toStrictEqual({
      step: "working",
      text: "Starting...",
    });

    await act(() => held.steps[0]?.("Loading qwen3..."));
    expect(result.current.phase).toStrictEqual({
      step: "working",
      text: "Loading qwen3...",
    });
    expect(record).not.toHaveBeenCalled();

    await act(async () => held.finish("Loaded."));

    expectLoaded(result.current.phase);
    expect(notifyLocalModelsChanged).toHaveBeenCalledTimes(1);
  });

  it("shows checking while it reads the server", async () => {
    vi.mocked(planContextSize).mockReturnValue(new Promise(() => {}));

    const { result } = setup();

    await act(() => result.current.apply("4096"));

    expect(result.current.phase).toStrictEqual({ step: "checking" });
  });

  it("asks first when it would reload, and runs only after yes", async () => {
    const { result, held } = await applyHeld(
      "This reloads qwen3. Anything else using it is affected.",
    );

    expect(result.current.phase).toStrictEqual(
      expect.objectContaining({
        step: "confirm",
        text: "This reloads qwen3. Anything else using it is affected.",
        button: "Reload",
      }),
    );
    expect(held.steps).toHaveLength(0);

    await act(() => result.current.confirm());
    expect(result.current.phase).toStrictEqual({
      step: "working",
      text: "Starting...",
    });
    await act(async () => held.finish("Loaded."));

    expectLoaded(result.current.phase);
  });

  it("changes nothing when the reload is declined", async () => {
    const { result, held } = await applyHeld("Reload?");

    await act(() => result.current.cancel());

    expect(result.current.phase).toStrictEqual({ step: "idle" });
    expect(held.steps).toHaveLength(0);
    expect(record).not.toHaveBeenCalled();
  });

  it("ignores a confirm when nothing is being asked", async () => {
    const { result } = setup();

    await act(() => result.current.confirm());

    expect(result.current.phase).toStrictEqual({ step: "idle" });
  });

  it("shows the server's error when the run fails, and records nothing", async () => {
    const { result, held } = await applyHeld();

    await act(async () => held.fail(new Error("Not enough memory")));

    expect(result.current.phase).toStrictEqual({
      step: "error",
      text: "Not enough memory",
    });
    expect(record).not.toHaveBeenCalled();
    // The server may have changed anyway (a model unloaded).
    expect(notifyLocalModelsChanged).toHaveBeenCalledTimes(1);
  });

  it("shows why it can't plan, and records nothing", async () => {
    vi.mocked(planContextSize).mockRejectedValue(
      new Error(`999 tokens is more than "qwen3" supports (8).`),
    );

    const { result } = setup();

    await act(async () => result.current.apply("999"));

    expect(result.current.phase).toStrictEqual({
      step: "error",
      text: `999 tokens is more than "qwen3" supports (8).`,
    });
    expect(record).not.toHaveBeenCalled();
  });

  it("records the size and says so when the model is already set up", async () => {
    vi.mocked(planContextSize).mockResolvedValue({
      kind: "nothing",
      message: "qwen3 is already loaded at 4096 tokens.",
    });

    const { result } = setup();

    await act(async () => result.current.apply("4096"));

    expect(result.current.phase).toStrictEqual({
      step: "done",
      text: "qwen3 is already loaded at 4096 tokens.",
    });
    expect(record).toHaveBeenCalledWith("qwen3", 4096);
  });

  it("starts over when the model changes, dropping a late result", async () => {
    let answer: (plan: ContextPlan) => void = () => {};

    vi.mocked(planContextSize).mockReturnValue(
      new Promise((resolve) => {
        answer = resolve;
      }),
    );

    const { result, rerender } = setup("a");

    await act(() => result.current.apply("4096"));
    rerender({ model: "b" });
    expect(result.current.phase).toStrictEqual({ step: "idle" });

    await act(async () => answer({ kind: "nothing", message: "late" }));

    expect(result.current.phase).toStrictEqual({ step: "idle" });
    expect(record).not.toHaveBeenCalled();
  });

  it("doesn't record or show a run that finishes after a model change", async () => {
    const { result, rerender, held } = await applyHeld(undefined, "a");

    rerender({ model: "b" });
    await act(async () => held.finish("Loaded."));

    expect(result.current.phase).toStrictEqual({ step: "idle" });
    expect(record).not.toHaveBeenCalled();
  });

  it("drops a failure and a step that arrive after a model change", async () => {
    const { result, rerender, held } = await applyHeld(undefined, "a");

    rerender({ model: "b" });
    await act(() => held.steps[0]?.("late step"));
    await act(async () => held.fail(new Error("late failure")));

    expect(result.current.phase).toStrictEqual({ step: "idle" });
  });

  it("drops a planning error that arrives after a model change", async () => {
    let fail: (error: Error) => void = () => {};

    vi.mocked(planContextSize).mockReturnValue(
      new Promise((_resolve, reject) => {
        fail = reject;
      }),
    );

    const { result, rerender } = setup("a");

    await act(() => result.current.apply("4096"));
    rerender({ model: "b" });
    await act(async () => fail(new Error("late")));

    expect(result.current.phase).toStrictEqual({ step: "idle" });
  });
});
