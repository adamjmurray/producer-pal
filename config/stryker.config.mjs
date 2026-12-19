// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// Stryker mutation testing config.
//
// Mutation testing introduces small faults ("mutants") into the source and
// checks whether the test suite fails. A surviving mutant = a behavior no test
// asserts on — a test-quality gap that line/branch coverage cannot detect.
//
// SCOPED on purpose: full-tree runs are expensive (hours). The area to mutate
// is selected by the `MUTATION_SCOPE` env var (default: notation), resolved
// against the scope table in mutation-scopes.mjs. Each scope carries its own
// `mutate` globs and `break` gate. Add domains there, not here.
//
// Run with: npm run mutation [-- <scope>...]  (see config/run-mutation.mjs)
// This is NOT part of `npm run check` — too slow for the per-PR hot path.

import { SCOPES } from "./mutation-scopes.mjs";

const scopeName = process.env.MUTATION_SCOPE ?? "notation";
const scope = SCOPES[scopeName];

if (scope == null) {
  throw new Error(
    `Unknown MUTATION_SCOPE "${scopeName}". Known scopes: ${Object.keys(SCOPES).join(", ")}`,
  );
}

/** @type {import('@stryker-mutator/api/core').PartialStrykerOptions} */
export default {
  packageManager: "npm",
  testRunner: "vitest",

  // The project's vitest config minus the repo-hygiene tests in src/test.
  vitest: {
    configFile: "config/vitest.mutation.config.ts",
  },

  // perTest coverage lets Stryker run only the tests that cover each mutant
  // instead of the whole 8k-test suite per mutant — the main runtime win.
  coverageAnalysis: "perTest",

  // Broad scopes run most of the suite first (~3 min on a dev machine), which
  // passes the 5-minute default on CI runners.
  dryRunTimeoutMinutes: 30,

  // Some mutants fill a list forever. Uncapped, each worker grows to about 5 GB
  // before it crashes, and a few at once can take down a 16 GB CI runner.
  testRunnerNodeArgs: ["--max-old-space-size=2048"],

  // Source to mutate, selected by MUTATION_SCOPE (see mutation-scopes.mjs).
  // Excludes tests, test helpers, and type-only modules; generated peggy
  // parsers are .js and are never matched by *.ts.
  mutate: scope.mutate,

  // Stryker copies the whole tree into its sandbox and ignores .gitignore.
  // .claude holds a symlinked directory it can't copy, plus local worktrees.
  ignorePatterns: [".claude"],

  // Off: it prepends `// @ts-nocheck` to files tests compare byte for byte
  // (plug-in host wrapper.js). Vitest doesn't type-check, so it isn't needed.
  disableTypeChecks: false,

  reporters: ["html", "clear-text", "progress"],

  // Per-scope report + incremental cache so runs of different scopes don't
  // clobber each other (a scoped run used to overwrite the shared incremental
  // file). Both live under reports/mutation/ (gitignored).
  htmlReporter: {
    fileName: `reports/mutation/${scopeName}.html`,
  },
  incremental: true,
  incrementalFile: `reports/mutation/${scopeName}-incremental.json`,

  // Ratcheted gate: the run FAILS (exit 1) if the score drops below `break`,
  // like the coverage and lint-suppression limits. Per-scope: notation sits at
  // 86 (~1 point below its 86.90% score for run-to-run timeout-classification
  // variance); tool domains are null (baseline mode, measure-only) until each
  // is triaged and earns a floor in its own PR. Raise a floor as the score
  // improves; never lower one without triaging why.
  thresholds: {
    high: 85,
    low: 60,
    break: scope.break,
  },
};
