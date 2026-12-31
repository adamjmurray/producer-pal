// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

/**
 * Vitest global setup: with E2E_MEASURE_HEAP=true, starts a file for
 * record-live-heap.ts to write to, and prints which test files left the most on
 * Live's V8 heap once the run ends.
 */
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { type LiveHeap } from "./read-live-heap.ts";

const REPORT_DIR = join(import.meta.dirname, "../../../test-reports/live-heap");
const FILES_SHOWN = 25;

/** Live's memory right after one test. */
export interface HeapSample extends LiveHeap {
  file: string;
  test: string;
  /** Live Sets this test file has opened so far */
  setOpens: number;
}

interface FileGrowth {
  file: string;
  growthMb: number;
  setOpens: number;
}

/**
 * Start recording when the run asked for it.
 *
 * @returns What prints the report after the run, or null when not measuring
 * @throws When asked to measure on anything but macOS
 */
export default function setup(): (() => void) | null {
  if (process.env.E2E_MEASURE_HEAP !== "true") {
    return null;
  }

  if (process.platform !== "darwin") {
    throw new Error("E2E_MEASURE_HEAP only works on macOS.");
  }

  mkdirSync(REPORT_DIR, { recursive: true });

  const startedAt = new Date().toISOString().replaceAll(":", "-").slice(0, 19);
  const samplesFile = join(REPORT_DIR, `${startedAt}.jsonl`);

  // Test workers start after this and inherit it
  process.env.E2E_HEAP_FILE = samplesFile;

  return () => {
    const lines = existsSync(samplesFile)
      ? readFileSync(samplesFile, "utf8").trim().split("\n")
      : [];
    const samples = lines.map((line) => JSON.parse(line) as HeapSample);

    process.stdout.write(
      `\n${liveHeapReport(samples)}\nEvery test: ${samplesFile}\n`,
    );
  };
}

/**
 * Say how Live's V8 heap grew over a run, and which test files grew it most.
 * One test's number means little: garbage not yet collected moves the heap by
 * several MB.
 *
 * @param samples - Every sample of the run, in order
 * @returns The report's text
 */
export function liveHeapReport(samples: HeapSample[]): string {
  if (samples.length === 0) {
    return "Live's V8 heap: nothing was recorded.";
  }

  const files = growthPerFile(samples);
  const setOpens = sum(files.map((file) => file.setOpens));
  const average = sum(files.map((file) => file.growthMb)) / (setOpens || 1);
  const extra = (file: FileGrowth): number =>
    file.growthMb - file.setOpens * average;
  const rows = files
    .toSorted((a, b) => extra(b) - extra(a))
    .slice(0, FILES_SHOWN)
    .map((file) =>
      [
        extra(file).toFixed(1).padStart(8),
        file.growthMb.toFixed(1).padStart(8),
        String(file.setOpens).padStart(8),
        ` ${file.file}`,
      ].join(" "),
    );

  return [
    `Live's V8 heap grew ${average.toFixed(2)} MB per Set opened (${setOpens} opened).`,
    ...liveRuns(samples),
    "",
    "Files by MB grown beyond that average:",
    "   extra    total     Sets  file",
    ...rows,
  ].join("\n");
}

/**
 * Add up each file's growth. A file's first growth is measured from the end of
 * the file before it; growth across a Live relaunch isn't counted.
 *
 * @param samples - Every sample of the run, in order
 * @returns One entry per file, in run order
 */
function growthPerFile(samples: HeapSample[]): FileGrowth[] {
  const files = new Map<string, FileGrowth>();
  let previous: HeapSample | undefined;

  for (const sample of samples) {
    const entry = files.get(sample.file) ?? {
      file: sample.file,
      growthMb: 0,
      setOpens: 0,
    };

    // The run's first sample has nothing to be measured from
    if (previous?.pid === sample.pid) {
      const opensBefore = previous.file === sample.file ? previous.setOpens : 0;

      entry.growthMb += sample.v8Mb - previous.v8Mb;
      entry.setOpens += sample.setOpens - opensBefore;
    }

    files.set(sample.file, entry);
    previous = sample;
  }

  return [...files.values()];
}

/**
 * Describe each Live process of the run, so a crash shows how full it was.
 *
 * @param samples - Every sample of the run, in order
 * @returns One line per process
 */
function liveRuns(samples: HeapSample[]): string[] {
  const pids = [...new Set(samples.map((sample) => sample.pid))];

  return pids.map((pid) => {
    const run = samples.filter((sample) => sample.pid === pid);
    const first = run[0] as HeapSample;
    const last = run.at(-1) as HeapSample;

    return `Live ${pid}: V8 heap ${first.v8Mb.toFixed(0)} -> ${last.v8Mb.toFixed(0)} MB, all of Live ${first.liveMb.toFixed(0)} -> ${last.liveMb.toFixed(0)} MB; last test: ${last.test}`;
  });
}

/**
 * Add numbers up.
 *
 * @param values - The numbers
 * @returns Their total
 */
function sum(values: number[]): number {
  return values.reduce((total, value) => total + value, 0);
}
