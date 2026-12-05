// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { expect } from "vitest";

// Stryker's instrumentation runs mutated code ~100x slower, so a wall-clock
// budget means nothing inside a mutation run.
const UNDER_MUTATION = process.env.STRYKER_MUTATOR_WORKER != null;

/**
 * Asserts that work started at `started` finished within the budget. Skipped
 * under Stryker; the work itself still runs there.
 * @param started - A `performance.now()` reading taken before the work
 * @param budgetMs - The most milliseconds the work may take
 */
export function expectWithinBudget(started: number, budgetMs: number): void {
  if (UNDER_MUTATION) {
    return;
  }

  expect(performance.now() - started).toBeLessThan(budgetMs);
}
