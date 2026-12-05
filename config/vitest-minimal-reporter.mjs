// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

/**
 * Minimal vitest reporter that only shows failures and a final summary line.
 * Used by npm run test/check to reduce output verbosity.
 *
 * A suite can fail with no failing test case (an import error, a beforeAll
 * that throws or times out), and vitest still exits 1. Those count as failures
 * here too, or the summary says "0 failed" over a failed run.
 */
export default class MinimalReporter {
  failures = [];
  passedCount = 0;

  onTestCaseResult(testCase) {
    // Check task.result.state for the actual test state
    const state = testCase.task?.result?.state;

    if (state === "pass") {
      this.passedCount++;
    } else if (state === "fail") {
      this.failures.push({
        name: testCase.fullName,
        errors: testCase.task?.result?.errors ?? [],
      });
    }
  }

  onTestRunEnd(testModules, unhandledErrors = []) {
    const files = testModules.length;

    for (const testModule of testModules) {
      this.addSuiteFailure(testModule.relativeModuleId, testModule.errors());

      for (const suite of testModule.children.allSuites()) {
        this.addSuiteFailure(
          `${testModule.relativeModuleId} > ${suite.fullName}`,
          suite.errors(),
        );
      }
    }

    this.addSuiteFailure("Unhandled errors", unhandledErrors);

    // Print failures with error messages
    for (const failure of this.failures) {
      process.stdout.write(`\n❌ ${failure.name}\n`);

      for (const error of failure.errors) {
        const msg = error.message || error.stack || String(error);

        process.stdout.write(`   ${msg}\n`);
      }
    }

    // Single summary line
    const status = this.failures.length > 0 ? "❌" : "✓";
    const failedCount = this.failures.length;

    process.stdout.write(
      `\n${status} ${files} files, ${this.passedCount} passed, ${failedCount} failed\n`,
    );
  }

  addSuiteFailure(name, errors) {
    if (errors.length > 0) {
      this.failures.push({ name, errors });
    }
  }
}
