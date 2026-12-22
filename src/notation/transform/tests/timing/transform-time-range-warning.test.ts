// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { applyTransforms } from "#src/notation/transform/transform-evaluator.ts";
import { warnSpyWithNotes } from "../transform-test-helpers.ts";

const PAST_THE_BAR =
  "Beat 7 exceeds the bar (beatsPerBar=4); it will land in a later bar — did you mean a higher bar number?";

// A range bound is the same for every note, so what it has to say is said once.
describe("a time range bound past the bar", () => {
  it.each([
    ["an assignment", "1|1-1|7: velocity = 50"],
    ["a note op", "1|1-1|7: delete"],
  ])("warns once for %s over many notes", (_, transform) => {
    const { warn, notes } = warnSpyWithNotes(
      [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5].map((start_time) => ({ start_time })),
    );

    applyTransforms(notes, transform, 4, 4);

    expect(warn.mock.calls).toStrictEqual([[PAST_THE_BAR]]);
    warn.mockRestore();
  });

  it("warns again for the next call's range", () => {
    const { warn, notes } = warnSpyWithNotes([{ start_time: 0 }]);

    applyTransforms(notes, "1|1-1|7: velocity = 50", 4, 4);
    applyTransforms(notes, "1|1-1|7: velocity = 50", 4, 4);

    expect(warn.mock.calls).toStrictEqual([[PAST_THE_BAR], [PAST_THE_BAR]]);
    warn.mockRestore();
  });
});
