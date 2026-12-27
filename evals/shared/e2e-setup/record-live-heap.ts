// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

/**
 * Vitest setup file: with E2E_MEASURE_HEAP=true, records Live's memory after
 * each e2e test. live-heap-report.ts picks the file and sums it up.
 */
import { appendFileSync } from "node:fs";
import { join, relative } from "node:path";
import { afterEach } from "vitest";
import { countLiveSetOpens } from "#evals/scenarios/open-live-set.ts";
import { type HeapSample } from "./live-heap-report.ts";
import { readLiveHeap } from "./read-live-heap.ts";

const REPO_ROOT = join(import.meta.dirname, "../../..");
const samplesFile = process.env.E2E_HEAP_FILE;

if (samplesFile) {
  afterEach(async ({ task }) => {
    const heap = await readLiveHeap();

    if (heap == null) {
      return;
    }

    const sample: HeapSample = {
      file: relative(REPO_ROOT, task.file.filepath),
      test: task.name,
      setOpens: countLiveSetOpens(),
      ...heap,
    };

    appendFileSync(samplesFile, `${JSON.stringify(sample)}\n`);
  });
}
