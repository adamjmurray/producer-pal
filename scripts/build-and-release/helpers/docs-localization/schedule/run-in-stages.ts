// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { mapConcurrent } from "#evals/decider/map-concurrent.ts";

/**
 * Run items in parallel, one stage at a time: a stage starts once everything
 * in the stage before it has finished. A failed item doesn't stop the others.
 * @param stages - Items by stage, in the order the stages run
 * @param limit - Most items to run at once
 * @param run - Runs one item
 * @param onError - Called as soon as an item fails
 */
export async function runInStages<T>(
  stages: T[][],
  limit: number,
  run: (item: T) => Promise<void>,
  onError: (item: T, error: unknown) => void,
): Promise<void> {
  for (const stage of stages) {
    await mapConcurrent(stage, limit, async (item) => {
      try {
        await run(item);
      } catch (error) {
        onError(item, error);
      }
    });
  }
}
