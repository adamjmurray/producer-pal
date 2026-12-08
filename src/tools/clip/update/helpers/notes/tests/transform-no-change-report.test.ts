// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { type TransformOutcome } from "#src/notation/transform/transformed-count.ts";
import { type NoteEvent } from "#src/notation/types.ts";
import { newClipReasons } from "../../entries/clip-reasons.ts";
import {
  reportTransformsChangedNothing,
  type StagedTransforms,
} from "../transform-no-change-report.ts";

/**
 * What one stage's transforms did, with `matched` notes picked and none changed.
 * @param matched - How many notes the selectors picked
 * @param flags - Whether it selected anything, and whether a statement failed
 * @param flags.selected - Whether any statement selected notes
 * @param flags.failed - Whether a statement failed or was skipped
 * @returns The outcome
 */
function outcome(
  matched: number,
  { selected = true, failed = false } = {},
): TransformOutcome {
  const notes = Array.from({ length: matched }, (_, i) => ({
    pitch: 60 + i,
  })) as NoteEvent[];

  return {
    changed: new Set(),
    deleted: [],
    original: new Map(),
    roots: new Map(),
    matched: new Set(notes),
    selected,
    failed,
  };
}

/**
 * What the clip said after a stage reported, with an earlier stage's outcome
 * handed over to it.
 * @param earlier - What the earlier stage did
 * @param later - What the later stage did
 * @returns What the clip's entry says
 */
function said(
  earlier: TransformOutcome | undefined,
  later: TransformOutcome | undefined,
): string[] {
  const reasons = newClipReasons();
  const staged: StagedTransforms = { defer: true };

  reportTransformsChangedNothing(
    reasons,
    "c",
    earlier,
    { transformed: 0 },
    staged,
  );
  staged.defer = false;
  reportTransformsChangedNothing(
    reasons,
    "c",
    later,
    { transformed: 0 },
    staged,
  );

  return reasons.said.get("c") ?? [];
}

describe("reportTransformsChangedNothing", () => {
  it("says nothing of a stage it was told to hand over, and judges it later", () => {
    const reasons = newClipReasons();
    const staged: StagedTransforms = { defer: true };

    reportTransformsChangedNothing(
      reasons,
      "c",
      outcome(2),
      { transformed: 0 },
      staged,
    );

    expect(reasons.said.size).toBe(0);
    expect(staged.counts).toStrictEqual({ transformed: 0 });
  });

  it("judges two stages by the one that matched more notes", () => {
    expect(said(outcome(3), outcome(1))).toStrictEqual([
      "the transforms changed none of the 3 matched notes",
    ]);
    expect(said(outcome(1), outcome(3))).toStrictEqual([
      "the transforms changed none of the 3 matched notes",
    ]);
  });

  it("counts the stages as having selected when either did", () => {
    expect(said(outcome(0, { selected: false }), outcome(0))).toStrictEqual([
      "no notes matched the selector",
    ]);
    expect(said(outcome(0), outcome(0, { selected: false }))).toStrictEqual([
      "no notes matched the selector",
    ]);
  });

  it("says nothing when neither stage selected anything", () => {
    expect(
      said(outcome(0, { selected: false }), outcome(0, { selected: false })),
    ).toStrictEqual([]);
  });

  it("says nothing when either stage had a statement fail", () => {
    expect(said(outcome(1, { failed: true }), outcome(1))).toStrictEqual([]);
    expect(said(outcome(1), outcome(1, { failed: true }))).toStrictEqual([]);
  });

  it("judges the one stage that ran, whichever it was", () => {
    expect(said(outcome(1), undefined)).toStrictEqual([
      "the transforms didn't change the 1 matched note",
    ]);
    expect(said(undefined, outcome(1))).toStrictEqual([
      "the transforms didn't change the 1 matched note",
    ]);
  });
});
