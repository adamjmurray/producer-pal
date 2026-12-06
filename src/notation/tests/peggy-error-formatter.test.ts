// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { expectWithinBudget } from "#src/notation/tests/expect-within-budget.ts";
import { isBarbeatSharp } from "../barbeat/parser/helpers/barbeat-comments.ts";
import {
  commentFreeLine,
  editDistance,
  fixParses,
  formatSyntaxError,
  isUnclosed,
  stripComments,
  type SyntaxFailure,
  zeroDenominatorHint,
} from "../peggy-error-formatter.ts";
import { type PeggySyntaxError } from "../peggy-parser-types.ts";

/**
 * @param offset - Where the parse stopped
 * @param line - 1-based line of the failure
 * @param column - 1-based column of the failure
 * @returns A Peggy-shaped syntax error
 */
function syntaxError(
  offset: number,
  line = 1,
  column = offset + 1,
): PeggySyntaxError {
  const point = { offset, line, column };

  return {
    name: "SyntaxError",
    message: "Expected ...",
    expected: [{ type: "literal", text: "]" }],
    found: null,
    location: { start: point, end: point },
  };
}

describe("formatSyntaxError", () => {
  it("names the position, the text there, and the detail", () => {
    let seen: SyntaxFailure | undefined;
    const message = formatSyntaxError(
      "demo syntax error",
      syntaxError(10, 2, 4),
      "C3 1|1\nE3 x 1|2",
      (failure) => {
        seen = failure;

        return "the fix.";
      },
    );

    expect(message).toBe(
      'demo syntax error at position 10 (line 2, column 4) near "x 1|2": the fix. Full syntax: the Producer Pal Skills, returned by ppal-connect.',
    );
    expect(seen).toStrictEqual({
      line: "E3 x 1|2",
      column: 3,
      expected: [{ type: "literal", text: "]" }],
      source: "C3 1|1\nE3 x 1|2",
      offset: 10,
    });
  });

  it("says where the input or the line ended", () => {
    expect(formatSyntaxError("e", syntaxError(3), "C3 ", () => "d")).toBe(
      "e at position 3 (line 1, column 4) at end of input: d Full syntax: the Producer Pal Skills, returned by ppal-connect.",
    );
    expect(formatSyntaxError("e", syntaxError(3), "C3 \nD3", () => "d")).toBe(
      "e at position 3 (line 1, column 4) at end of line: d Full syntax: the Producer Pal Skills, returned by ppal-connect.",
    );
  });

  it("shortens long text at the failure", () => {
    const message = formatSyntaxError(
      "e",
      syntaxError(0),
      "x".repeat(40),
      () => "d",
    );

    expect(message).toContain(`near "${"x".repeat(24)}…"`);
  });
});

describe("hint helpers", () => {
  it("strips comments but keeps a sharp", () => {
    expect(stripComments("C#3 1|1 // [ note", isBarbeatSharp)).toBe("C#3 1|1 ");
    expect(stripComments("C3 /* ( */ 1|1 # )", isBarbeatSharp)).toBe(
      "C3   1|1 ",
    );
  });

  it("follows the sharp rule it is given", () => {
    const never = (): boolean => false;
    const always = (): boolean => true;

    expect(stripComments("a#b", never)).toBe("a");
    expect(stripComments("a#b", always)).toBe("a#b");
  });

  it("keeps an unclosed block comment, as the grammars do", () => {
    expect(stripComments("a /* b", isBarbeatSharp)).toBe("a /* b");
    expect(stripComments("a /* b */ c /* d", isBarbeatSharp)).toBe(
      "a   c /* d",
    );
  });

  it("strips line comments up to the line end only", () => {
    expect(stripComments("a // b\nc # d\r\ne", isBarbeatSharp)).toBe(
      "a \nc \r\ne",
    );
  });

  it("stays linear on many unclosed block openers", () => {
    const start = performance.now();

    stripComments("/*".repeat(50_000), isBarbeatSharp);

    expectWithinBudget(start, 1000);
  });

  it("finds the failing line without comments, even across lines", () => {
    const source = "a /* x\ny */ b # c\nd e";

    expect(
      commentFreeLine({ source, offset: 20 } as SyntaxFailure, isBarbeatSharp),
    ).toStrictEqual({ line: "d e", column: 2 });
    expect(
      commentFreeLine({ source, offset: 0 } as SyntaxFailure, isBarbeatSharp),
    ).toStrictEqual({ line: "a   b ", column: 0 });
  });

  it("spots an unclosed bracket", () => {
    expect(isUnclosed("[C3 E3", "[", "]")).toBe(true);
    expect(isUnclosed("[C3 E3]", "[", "]")).toBe(false);
  });

  it("spots a zero note-value denominator, but not n/0.5", () => {
    expect(zeroDenominatorHint("C3 1|1+n1/0")).toContain("(got n1/0)");
    expect(zeroDenominatorHint("n/0.5 C3")).toBeNull();
    expect(zeroDenominatorHint("clip.position/0")).toBeNull();
    expect(zeroDenominatorHint("C3 1|1+n/05")).toContain(
      "can't start with 0 (got n/05)",
    );
  });

  it("measures edit distance", () => {
    expect(editDistance("kck", "kick")).toBe(1);
    expect(editDistance("melod", "melody")).toBe(1);
  });

  it("reports whether a fix parses", () => {
    const parse = (text: string): string => {
      if (text !== "ok") {
        throw new Error("no");
      }

      return text;
    };

    expect(fixParses(parse, "ok")).toBe(true);
    expect(fixParses(parse, "bad")).toBe(false);
  });
});
