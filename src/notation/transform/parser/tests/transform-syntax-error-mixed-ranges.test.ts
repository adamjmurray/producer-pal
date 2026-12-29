// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { errorFor } from "#src/notation/transform/parser/tests/transform-syntax-error-test-helpers.ts";
import { parse } from "#src/notation/transform/parser/transform-parser.ts";

/**
 * @param range - A refused range
 * @param numerator - Time signature numerator
 * @param denominator - Time signature denominator
 * @returns The ranges its hint suggests, each checked to parse in that meter
 */
function suggestionsFor(
  range: string,
  numerator = 4,
  denominator = 4,
): string[] {
  const hint = errorFor(`${range}: v1`, numerator, denominator).split(
    " — write ",
  )[1];
  const suggestions = [...(hint ?? "").matchAll(/"([^"]+)"/g)].map(
    (match) => match[1] as string,
  );

  for (const suggestion of suggestions) {
    expect(() =>
      parse(`${suggestion}: v1`, {
        beatsPerBar: numerator,
        timeSigDenominator: denominator,
      }),
    ).not.toThrow();
  }

  return suggestions;
}

describe("hints for a range mixing a whole bar with a beat", () => {
  it.each([
    ["1|*-2|3", ["1|*-<2|3", "1|*-2|*"]],
    ["1|*-2|3.5", ["1|*-<2|3.5", "1|*-2|*"]],
    ["1|*-2|3+n/12", ["1|*-<2|3+n/12", "1|*-2|*"]],
    ["1|*-2|1-n3/12", ["1|*-<2|1-n3/12", "1|*-2|*"]],
    ["1|3-<2|*", ["1|3-<2|1", "1|3-2|*"]],
    ["1|1.5+n/12-<2|*", ["1|1.5+n/12-<2|1", "1|1.5+n/12-2|*"]],
    ["2|1-n/12-<2|*", ["2|1-n/12-<2|1", "2|1-n/12-2|*"]],
    ["1|*-<2|*", ["1|*-<2|1", "1|*-2|*"]],
    ["10|*-12|3", ["10|*-<12|3", "10|*-12|*"]],
  ])("suggests both readings of %s", (range, expected) => {
    expect(suggestionsFor(range)).toStrictEqual(expected);
  });

  it.each([
    ["stopping before its own start", "3|*-3|1", ["3|*-3|*"]],
    ["stopping before its own start, with -<", "3|*-<3|*", ["3|*-3|*"]],
    ["an empty range written across a bar line", "1|5-<2|*", ["1|5-2|*"]],
    ["ending before it starts", "3|2-<3|*", ["3|2-3|*"]],
    ["a beat that doesn't parse", "3|*-4|4/3", ["3|*-4|*"]],
    ["a missing beat", "3|*-4|", ["3|*-4|*"]],
  ])("leaves out %s", (_name, range, expected) => {
    expect(suggestionsFor(range)).toStrictEqual(expected);
  });

  it("checks suggestions in the clip's meter", () => {
    // 3|5 is inside a 6/8 bar and past the end of a 4/4 one.
    expect(suggestionsFor("3|5-<3|*", 6, 8)).toStrictEqual(["3|5-3|*"]);
    expect(errorFor("3|5-<3|*: v1")).not.toContain("write");
  });

  it.each([
    ["no reading works", "3|*-1|2"],
    ["the start is malformed", "1|1.5.5-<2|*"],
    ["it would echo a huge range", `1|*-2|${"1".repeat(1000)}`],
  ])("gives the generic error when %s", (_name, range) => {
    const error = errorFor(`${range}: v1`);

    expect(error).toContain('expected ":"');
    expect(error.length).toBeLessThan(400);
  });

  it("suggests a fix for a selector paired with a pitch", () => {
    expect(errorFor("C1 1|*-2|3 where(note.velocity > 3): v1")).toContain(
      'write "1|*-<2|3" to stop before 2|3 or "1|*-2|*" to include all of bar 2.',
    );
  });
});
