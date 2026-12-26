// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { type FunctionNode } from "#src/notation/transform/parser/transform-parser.ts";
import {
  parseAssignments,
  readTransformGrammar,
  ruleAlternatives,
} from "./parse-test-helpers.ts";

/** The grammar rules that enumerate expression-function names. */
const NAME_RULES = ["cyclicalFunctionName", "otherFunctionName"];

// Aliases the grammar accepts but the unknown-function error must not
// advertise, so it keeps teaching one canonical name per function.
const ALIASES = new Set(["random"]);

describe("Transform Parser - Function Keywords", () => {
  // The unknown-function error names every function the grammar accepts, from a
  // list the grammar keeps by hand. Read that list back out of the message and
  // check each name really parses, so a rule renamed or added without touching
  // the list fails here rather than sending a model after a function that
  // doesn't exist.
  describe("unknown function error", () => {
    /**
     * @param text - A transform line
     * @returns Why it doesn't parse, or "" when it does
     */
    function parseFailure(text: string): string {
      try {
        parseAssignments(text);
      } catch (error) {
        return error instanceof Error ? error.message : String(error);
      }

      return "";
    }

    /** @returns The function names the error message advertises */
    function advertisedNames(): string[] {
      const message = parseFailure("velocity += nosuchfn(1)");

      return (/available: ([^.]+)\./.exec(message)?.[1] ?? "").split(", ");
    }

    it("advertises only functions the grammar accepts", () => {
      const names = advertisedNames();

      expect(names.length).toBeGreaterThan(20);

      for (const name of names) {
        // Args differ per function; any parse failure OTHER than "unknown
        // function" means the name itself is real.
        expect(parseFailure(`velocity += ${name}(1)`)).not.toContain(
          `unknown function ${name}()`,
        );
      }
    });

    it("advertises every function the grammar accepts", () => {
      const grammar = readTransformGrammar();
      const declared = new Set(
        NAME_RULES.flatMap((rule) => ruleAlternatives(grammar, rule)),
      );

      // `swing` has its own rule — an argument list no other function takes —
      // so it appears in neither name rule.
      declared.add("swing");

      for (const alias of ALIASES) {
        declared.delete(alias);
      }

      expect(advertisedNames().toSorted()).toStrictEqual(
        [...declared].toSorted(),
      );
    });

    it("does not advertise the random alias", () => {
      expect(advertisedNames()).not.toContain("random");
    });
  });

  describe("aliases", () => {
    it("parses random() as rand()", () => {
      const result = parseAssignments("velocity += random(1, 10)");

      expect(result[0]!.expression).toStrictEqual({
        type: "function",
        name: "rand",
        args: [1, 10],
        sync: false,
        raw: false,
      });
    });

    it("parses random() with no args", () => {
      const node = parseAssignments("velocity += random()")[0]!
        .expression as FunctionNode;

      expect(node.name).toBe("rand");
      expect(node.args).toStrictEqual([]);
    });
  });

  describe("sync keyword", () => {
    it("parses cos with note-value period and sync", () => {
      const result = parseAssignments("velocity += cos(n/4, sync)");

      expect(result[0]!.expression).toStrictEqual({
        type: "function",
        name: "cos",
        args: [{ type: "nDuration", wholeNoteFraction: 0.25 }],
        sync: true,
        raw: false,
      });
    });

    it("parses tri with period, phase, and sync", () => {
      const result = parseAssignments("velocity += tri(n/2, 0.5, sync)");

      expect(result[0]!.expression).toStrictEqual({
        type: "function",
        name: "tri",
        args: [{ type: "nDuration", wholeNoteFraction: 0.5 }, 0.5],
        sync: true,
        raw: false,
      });
    });

    it("parses square with all args and sync", () => {
      const result = parseAssignments("velocity += square(n/2, 0, 0.75, sync)");

      expect(result[0]!.expression).toStrictEqual({
        type: "function",
        name: "square",
        args: [{ type: "nDuration", wholeNoteFraction: 0.5 }, 0, 0.75],
        sync: true,
        raw: false,
      });
    });

    it("parses saw with a bar-length period and sync", () => {
      const result = parseAssignments(
        "velocity += saw(clip.barDuration, sync)",
      );

      expect(result[0]!.expression).toStrictEqual({
        type: "function",
        name: "saw",
        args: [{ type: "variable", namespace: "clip", name: "barDuration" }],
        sync: true,
        raw: false,
      });
    });

    it("rejects sync on swing", () => {
      expect(() => parseAssignments("timing = swing(0.05, sync)")).toThrow(
        'but "s" found',
      );
    });

    it("rejects sync on rand", () => {
      expect(() => parseAssignments("velocity += rand(sync)")).toThrow(
        'but "s" found',
      );
    });

    it("rejects sync on ramp", () => {
      expect(() => parseAssignments("velocity += ramp(0, 1, sync)")).toThrow(
        'but "s" found',
      );
    });

    it("rejects sync on round", () => {
      expect(() => parseAssignments("velocity += round(sync)")).toThrow(
        'but "s" found',
      );
    });

    it("rejects sync on choose", () => {
      expect(() => parseAssignments("velocity += choose(1, 2, sync)")).toThrow(
        'but "s" found',
      );
    });
  });

  describe("removed period syntax (Nt, N:Nt)", () => {
    it.each([
      "velocity += cos(1t)",
      "velocity += cos(4t, sync)",
      "velocity += cos(1:0t)",
      "velocity += cos(4:0t, sync)",
      "velocity += cos(1/2t)",
      // Mixed-number periods (`int+fraction`), bare and colon-prefixed: the
      // fraction must not swallow the trailing `t` and mask the removed syntax.
      "velocity += cos(1+1/2t)",
      "velocity += cos(2:1+1/2t)",
      "timing = quant(1/4t)",
      "timing = swing(0.05, 1/2t)",
    ])("rejects %s", (expr) => {
      expect(() => parseAssignments(expr)).toThrow("no longer supported");
    });
  });

  describe("raw keyword", () => {
    it.each([
      ["swing(0.05, raw)", [0.05], true],
      [
        "swing(0.03, n/8, raw)",
        [0.03, { type: "nDuration", wholeNoteFraction: 0.125 }],
        true,
      ],
      ["swing(0.05)", [0.05], false],
      [
        "swing(0.05, n/8)",
        [0.05, { type: "nDuration", wholeNoteFraction: 0.125 }],
        false,
      ],
    ] as const)("parses %s", (expr, expectedArgs, expectedRaw) => {
      const result = parseAssignments(`timing = ${expr}`);
      const node = result[0]!.expression as FunctionNode;

      expect(node.name).toBe("swing");
      expect(node.args).toStrictEqual(expectedArgs);
      expect(node.raw).toBe(expectedRaw);
    });

    it("rejects raw on non-swing functions", () => {
      expect(() => parseAssignments("velocity += rand(raw)")).toThrow(
        'but "r" found',
      );
      expect(() => parseAssignments("velocity += cos(n/4, raw)")).toThrow(
        'but "r" found',
      );
    });
  });
});
