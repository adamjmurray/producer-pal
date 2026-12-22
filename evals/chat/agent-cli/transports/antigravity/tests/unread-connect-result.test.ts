// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { type FileRead, unreadConnectError } from "../unread-connect-result.ts";

const READ_LIMIT = 46_080;

/**
 * Build a read of the result step 4 saved.
 *
 * @param range - `StartLine`, `EndLine` and `ByteOffset`, when sent
 * @returns The read's parameters
 */
function read(range: FileRead = {}): FileRead {
  return { ...range, Path: "/brain/x/.system_generated/steps/4/output.txt" };
}

/**
 * Build a file of same-sized lines.
 *
 * @param count - How many lines
 * @param bytes - Each line's size as `read_file` shows it: number and newline
 *   included
 * @returns The file's text
 */
function lines(count: number, bytes: number): string {
  return Array.from({ length: count }, (_, index) =>
    "x".repeat(bytes - `${index + 1}: \n`.length),
  ).join("\n");
}

/**
 * Check whether the reads add up to the whole file.
 *
 * @param text - The saved file
 * @param reads - The turn's reads
 * @returns True when nothing is reported
 */
function readWhole(text: string, reads: FileRead[]): boolean {
  return unreadConnectError([{ stepIndex: 4, text }], reads) == null;
}

describe("unreadConnectError", () => {
  const ten = lines(10, 20);

  it.each<[string, FileRead[]]>([
    ["one read with no range", [read()]],
    ["one read of every line", [read({ StartLine: 1, EndLine: 10 })]],
    ["an end past the last line", [read({ StartLine: 1, EndLine: 800 })]],
    ["only an end line", [read({ EndLine: 10 })]],
    [
      "adjacent pieces",
      [read({ StartLine: 1, EndLine: 5 }), read({ StartLine: 6, EndLine: 10 })],
    ],
    [
      "overlapping pieces, out of order",
      [
        read({ StartLine: 7 }),
        read({ StartLine: 1, EndLine: 4 }),
        read({ StartLine: 2, EndLine: 8 }),
      ],
    ],
    ["a stray read past the end", [read(), read({ StartLine: 50 })]],
  ])("accepts %s", (_label, reads) => {
    expect(readWhole(ten, reads)).toBe(true);
  });

  it.each<[string, FileRead[]]>([
    ["nothing", []],
    ["the first lines", [read({ StartLine: 1, EndLine: 9 })]],
    ["the last lines", [read({ StartLine: 2 })]],
    [
      "the same lines twice",
      [read({ StartLine: 1, EndLine: 5 }), read({ StartLine: 1, EndLine: 5 })],
    ],
    [
      "all but one line",
      [read({ StartLine: 1, EndLine: 5 }), read({ StartLine: 7, EndLine: 10 })],
    ],
    ["another step's file", [{ Path: "/brain/x/steps/14/output.txt" }]],
  ])("reports a file the model read %s of", (_label, reads) => {
    expect(readWhole(ten, reads)).toBe(false);
  });

  it("does not count a final newline as another line", () => {
    expect(readWhole(`${ten}\n`, [read({ StartLine: 1, EndLine: 10 })])).toBe(
      true,
    );
  });

  it("counts only what fits in one read, whatever range it asked for", () => {
    const big = lines(100, 500);

    expect(readWhole(big, [read()])).toBe(false);
    expect(readWhole(big, [read({ StartLine: 1, EndLine: 100 })])).toBe(false);
    expect(readWhole(big, [read(), read({ ByteOffset: READ_LIMIT })])).toBe(
      true,
    );
  });

  it("measures a byte offset from the read's own start line", () => {
    // Lines 11-110 are 50,000 bytes, so their first read is cut short.
    const big = lines(110, 500);
    const head = read({ StartLine: 1, EndLine: 10 });
    const rest = { StartLine: 11, EndLine: 110 };

    expect(readWhole(big, [head, read(rest)])).toBe(false);
    expect(
      readWhole(big, [
        head,
        read(rest),
        read({ ...rest, ByteOffset: READ_LIMIT }),
      ]),
    ).toBe(true);
  });

  it("accepts a file that exactly fills one read", () => {
    // The limit doesn't count the final newline.
    const exact = lines(1, READ_LIMIT + 1);

    expect(readWhole(exact, [read()])).toBe(true);
    expect(readWhole(`x${exact}`, [read()])).toBe(false);
  });

  it("measures text in bytes, not characters", () => {
    expect(readWhole("é".repeat(READ_LIMIT / 2), [read()])).toBe(false);
  });

  it("counts at most 800 lines per read", () => {
    const long = lines(1000, 10);

    expect(readWhole(long, [read()])).toBe(false);
    expect(readWhole(long, [read(), read({ StartLine: 801 })])).toBe(true);
    expect(
      readWhole(long, [
        read({ StartLine: 1, EndLine: 199 }),
        read({ EndLine: 1000 }),
      ]),
    ).toBe(false);
    expect(
      readWhole(long, [
        read({ StartLine: 1, EndLine: 200 }),
        read({ EndLine: 1000 }),
      ]),
    ).toBe(true);
  });

  it.each<[string, FileRead[], string]>([
    [
      "no reads",
      [],
      "(Read to byte 0 of 60,000, line numbers included; reads: none)",
    ],
    [
      "each read's range and offset, in the order sent",
      [
        read({ StartLine: 11, EndLine: 100 }),
        read({ StartLine: 1, EndLine: 10 }),
        read({ StartLine: 11, EndLine: 100, ByteOffset: 50_000 }),
        read({ StartLine: 119 }),
        read({ EndLine: 5 }),
        read({ ByteOffset: 59_999 }),
        { Path: "/brain/x/steps/14/output.txt" },
      ],
      "(Read to byte 50,000 of 60,000, line numbers included; reads: " +
        "lines 11-100, lines 1-10, lines 11-100 from byte 50000, " +
        "lines 119-, lines -5, all lines from byte 59999)",
    ],
  ])("ends the one-line error with %s", (_label, reads, ending) => {
    const error = unreadConnectError(
      [{ stepIndex: 4, text: lines(120, 500) }],
      reads,
    );

    expect(error?.endsWith(` ${ending}`)).toBe(true);
    expect(error).not.toContain("\n");
  });

  it("reports nothing when no connect result was saved", () => {
    expect(unreadConnectError([], [])).toBeUndefined();
  });

  it("accepts a second connect read whole after a partial one", () => {
    const connects = [
      { stepIndex: 2, text: ten },
      { stepIndex: 4, text: ten },
    ];

    expect(unreadConnectError(connects, [read()])).toBeUndefined();
    expect(
      unreadConnectError(connects, [read({ StartLine: 1, EndLine: 3 })]),
    ).toContain("ppal-connect");
  });
});
