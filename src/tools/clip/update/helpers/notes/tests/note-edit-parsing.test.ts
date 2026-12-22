// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { type Notation } from "#src/shared/notation.ts";
import { parseNoteEdits } from "../note-edit-parsing.ts";

describe("parseNoteEdits", () => {
  it.each(["barbeat", "midi-json", "stark"] as Notation[])(
    "reads a transform sent without notes, in %s",
    (notation) => {
      expect(() =>
        parseNoteEdits(
          { transformString: "velocity = 64", context: { notation } },
          4,
          4,
        ),
      ).not.toThrow();
    },
  );

  it("refuses notes that can't be read", () => {
    expect(() =>
      parseNoteEdits(
        { notationString: "[{", context: { notation: "midi-json" } },
        4,
        4,
      ),
    ).toThrow("Invalid MIDI JSON");
  });

  it("refuses a transform that can't be read", () => {
    expect(() =>
      parseNoteEdits({ transformString: "velocity =", context: {} }, 4, 4),
    ).toThrow(
      'transform syntax error at position 10 (line 1, column 11) at end of input: nothing after "velocity =" — add a value, e.g. "velocity = 100".',
    );
  });
});
