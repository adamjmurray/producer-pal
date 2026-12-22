// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { TOOLS } from "#evals/shared/tool-names.ts";

/**
 * Most bytes one `read_file` call returns, line-number prefixes included.
 *
 * If agy raises it, whole reads get reported as partial. The sign is a byte
 * offset in the error that isn't a multiple of this: a cut read tells the model
 * which offset to continue from. A limit above the file's size leaves no offset.
 */
const MAX_READ_BYTES = 46_080;

/**
 * Most lines one `read_file` call returns. Inferred, not seen in a real read:
 * the tool states a line limit, and connect results are under 500 lines.
 */
const MAX_READ_LINES = 800;

/** A tool result Antigravity saved to a file instead of returning. */
export interface SavedResult {
  /** The tool step's index, which names the file's folder. */
  stepIndex: number;
  text: string;
}

/** The parameters of a finished `read_file` step. */
export type FileRead = Record<string, unknown>;

/**
 * Report a saved ppal-connect result the model didn't read to the end.
 *
 * One connect read whole is enough: the model got the Skills.
 *
 * @param connects - The turn's saved connect results
 * @param reads - The turn's file reads
 * @returns Error message, or undefined when there is nothing to report
 */
export function unreadConnectError(
  connects: SavedResult[],
  reads: FileRead[],
): string | undefined {
  const progress = connects.map((connect) => readProgress(connect, reads));
  const last = progress.at(-1);

  if (last == null || progress.some(({ readTo, size }) => readTo >= size)) {
    return undefined;
  }

  return (
    `the agy CLI saved the ${TOOLS.connect} result to a file the model didn't ` +
    `read to the end, so the model never read all of the Skills. This run ` +
    `would grade something else. (Read to byte ${formatBytes(last.readTo)} of ` +
    `${formatBytes(last.size)}, line numbers included; reads: ` +
    `${last.reads.map(describeRead).join(", ") || "none"})`
  );
}

/** How far a turn's reads got through one saved result. */
interface ReadProgress {
  /** Bytes read from the start without a gap. */
  readTo: number;
  size: number;
  /** The reads of this file, in the order the model made them. */
  reads: FileRead[];
}

/**
 * @param saved - A saved result
 * @param allReads - The turn's file reads, of any file
 * @returns How far the reads of this file got, in the numbered file's bytes
 */
function readProgress(saved: SavedResult, allReads: FileRead[]): ReadProgress {
  const file = `/steps/${saved.stepIndex}/output.txt`;
  const offsets = lineOffsets(saved.text);
  const size = offsets.at(-1) as number;
  const reads = allReads.filter((read) => String(read.Path).endsWith(file));
  const spans = reads
    .map((read) => returnedSpan(read, offsets))
    .toSorted((a, b) => a.start - b.start);
  let readTo = 0;

  for (const { start, end } of spans) {
    if (start > readTo) {
      break;
    }

    readTo = Math.max(readTo, end);
  }

  return { readTo, size, reads };
}

/**
 * @param read - A read's parameters
 * @returns What it asked for, such as `lines 201-479 from byte 46080`
 */
function describeRead(read: FileRead): string {
  const { StartLine: start, EndLine: end, ByteOffset: offset } = read;
  const range =
    start == null && end == null
      ? "all lines"
      : `lines ${formatParameter(start)}-${formatParameter(end)}`;

  return offset == null
    ? range
    : `${range} from byte ${formatParameter(offset)}`;
}

/**
 * @param value - A read parameter, if the model sent it
 * @returns The value as sent, or nothing
 */
function formatParameter(value: unknown): string {
  return value == null ? "" : JSON.stringify(value);
}

/**
 * @param bytes - A byte count
 * @returns The count with thousands separators
 */
function formatBytes(bytes: number): string {
  return bytes.toLocaleString("en-US");
}

/**
 * Find where each line starts in the file as `read_file` shows it: every line
 * prefixed with its number (`12: text`).
 *
 * @param text - The file's text
 * @returns Each line's byte offset, then the offset past the last line
 */
function lineOffsets(text: string): number[] {
  // A final newline ends the last line; it doesn't start an empty one.
  const lines = text.replace(/\n$/, "").split("\n");
  const offsets = [0];
  let offset = 0;

  for (const [index, line] of lines.entries()) {
    offset += Buffer.byteLength(`${index + 1}: ${line}\n`);
    offsets.push(offset);
  }

  return offsets;
}

/**
 * Work out what a read returned, which can be less than it asked for: past the
 * byte limit the tool cuts the range, and the model has to call again with a
 * `ByteOffset` into it. The stream doesn't show the cut.
 *
 * @param read - The read's parameters; lines are 1-based and inclusive
 * @param offsets - The file's line offsets
 * @returns The bytes returned, as offsets into the numbered file
 */
function returnedSpan(
  read: FileRead,
  offsets: number[],
): { start: number; end: number } {
  const lineCount = offsets.length - 1;
  const endLine = Math.min(Number(read.EndLine ?? lineCount), lineCount);
  // With only an EndLine, the tool returns the lines leading up to it.
  const defaultStart =
    read.EndLine == null ? 1 : Math.max(1, endLine - MAX_READ_LINES + 1);
  const startLine = Number(read.StartLine ?? defaultStart);
  const lastLine = Math.min(endLine, startLine + MAX_READ_LINES - 1);
  const start =
    (offsets[startLine - 1] ?? Infinity) + Number(read.ByteOffset ?? 0);
  const rangeEnd = offsets[lastLine] ?? 0;
  // The tool doesn't count the range's own final newline.
  const cut = start + MAX_READ_BYTES < rangeEnd - 1;

  return { start, end: cut ? start + MAX_READ_BYTES : rangeEnd };
}
