// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from "vitest";
import { runInStages } from "../schedule/run-in-stages.ts";

/** Lets every pending promise callback run. */
const settle = (): Promise<void> =>
  new Promise((resolve) => setImmediate(resolve));

interface ManualRun {
  started: string[];
  /** Finishes a started item, with an error when given one. */
  finish: (item: string, error?: Error) => Promise<void>;
  onError: ReturnType<typeof vi.fn<(item: string, error: unknown) => void>>;
  done: Promise<void>;
}

/**
 * Start a run whose items finish only when the test says so.
 * @param stages - Items by stage
 * @param limit - Most items to run at once
 * @returns Handles to watch and steer the run
 */
function startRun(stages: string[][], limit: number): ManualRun {
  const started: string[] = [];
  const running = new Map<string, (error?: Error) => void>();
  const onError = vi.fn<(item: string, error: unknown) => void>();
  const done = runInStages(
    stages,
    limit,
    (item) => {
      started.push(item);

      return new Promise((resolve, reject) => {
        running.set(item, (error) =>
          error == null ? resolve() : reject(error),
        );
      });
    },
    onError,
  );

  return {
    started,
    finish: async (item, error) => {
      running.get(item)?.(error);
      await settle();
    },
    onError,
    done,
  };
}

describe("runInStages", () => {
  it("never runs more than the limit, and fills a slot as it frees up", async () => {
    const { started, finish, done } = startRun([["a", "b", "c", "d"]], 2);

    expect(started).toStrictEqual(["a", "b"]);

    // Items can finish in any order
    await finish("b");
    expect(started).toStrictEqual(["a", "b", "c"]);
    await finish("c");
    expect(started).toStrictEqual(["a", "b", "c", "d"]);

    await finish("d");
    await finish("a");
    await done;
  });

  it("starts a stage only when the one before it has finished", async () => {
    const { started, finish, done } = startRun([["a", "b"], [], ["c"]], 4);

    await finish("a");
    expect(started).toStrictEqual(["a", "b"]);
    await finish("b");
    expect(started).toStrictEqual(["a", "b", "c"]);

    await finish("c");
    await done;
  });

  it("reports a failed item at once and runs the rest", async () => {
    const { started, finish, onError, done } = startRun([["a", "b"], ["c"]], 1);
    const error = new Error("broken");

    await finish("a", error);
    expect(onError.mock.calls).toStrictEqual([["a", error]]);
    expect(started).toStrictEqual(["a", "b"]);

    await finish("b");
    await finish("c");
    await done;
    expect(onError).toHaveBeenCalledTimes(1);
  });
});
