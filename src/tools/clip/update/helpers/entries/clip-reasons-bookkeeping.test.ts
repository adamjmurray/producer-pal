// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from "vitest";
import {
  clipIgnoredParams,
  clipLandedNothing,
  ignoreClipParams,
  moveClipReasons,
  newClipReasons,
  noteClipColor,
  noteClipReadBack,
  noteClipReason,
  noteTakeLanesMade,
  refuseClipWork,
  reportClipReasons,
} from "./clip-reasons.ts";
import { type ClipResult } from "#src/tools/clip/helpers/clip-results.ts";

/**
 * What the collector has to say about a clip, as the entry it lands on.
 * @param reasons - The collector
 * @param id - The clip, by the id the call found it at
 * @param path - The path the entry already names, if any
 * @returns The entry
 */
function reported(
  reasons: ReturnType<typeof newClipReasons>,
  id: string,
  path?: string,
): ClipResult {
  const entry: ClipResult = path == null ? { id } : { id, path };

  reportClipReasons(reasons, id, entry);

  return entry;
}

describe("clip reasons - a fresh collector", () => {
  it("has said nothing, and has not stalled listing envelopes", () => {
    const reasons = newClipReasons();

    expect(reasons.envelopeReads).toStrictEqual({ stalled: false });
    expect(reported(reasons, "c")).toStrictEqual({ id: "c" });
    expect(clipLandedNothing(reasons, "c")).toBe(false);
  });
});

describe("clip reasons - noting what happened", () => {
  it("journals take lanes made, and counts them as landed work", () => {
    const reasons = newClipReasons();
    const journal = vi.fn();

    reasons.journal = journal;
    refuseClipWork(reasons, "c", "not moved");
    noteTakeLanesMade(reasons, "c", "l1-l2", 3);

    expect(journal).toHaveBeenCalledExactlyOnceWith("take lane l1-l2 made", {
      id: "c",
      created: "l1-l2",
    });
    expect(reported(reasons, "c")).toStrictEqual({
      id: "c",
      created: "l1-l2",
      detail: "not moved; take lanes l1-l2 made on t3",
    });
    expect(reported(reasons, "c", "t3/l2[1|1]")).toStrictEqual({
      id: "c",
      path: "t3/l2[1|1]",
      created: "l1-l2",
      detail: "not moved",
    });
    expect(clipLandedNothing(reasons, "c")).toBe(false);
  });

  it("keeps no read-back entry for a write that had nothing to show", () => {
    const reasons = newClipReasons();

    noteClipReadBack(reasons, "c", {});

    expect(reported(reasons, "c")).toStrictEqual({ id: "c" });
    // Not even an empty one: a later read-back would merge into it.
    expect(reasons.readBacks.has("c")).toBe(false);

    noteClipReadBack(reasons, "c", { start: 1 });
    noteClipReadBack(reasons, "c", { length: 2 });

    expect(reported(reasons, "c")).toStrictEqual({
      id: "c",
      start: 1,
      length: 2,
      detail: "start, length read back as shown, not as sent",
    });
  });

  it("keeps no color for a clip whose color landed as asked", () => {
    const reasons = newClipReasons();

    noteClipColor(reasons, "c", { detail: "color is not in the palette" });

    expect(reasons.colors.has("c")).toBe(false);
    expect(reported(reasons, "c")).toStrictEqual({
      id: "c",
      detail: "color is not in the palette",
    });
  });
});

describe("clip reasons - handing a clip's reasons to another id", () => {
  it("leaves nothing behind under the old id", () => {
    const reasons = newClipReasons();

    noteClipReason(reasons, "from", "something");
    ignoreClipParams(reasons, "from", ["notes"], "ignored");
    noteClipColor(reasons, "from", { color: "#FF0000" });
    noteTakeLanesMade(reasons, "from", "l1", 0);
    noteClipReadBack(reasons, "from", { start: 1 });
    moveClipReasons(reasons, "from", "to");

    expect(reported(reasons, "from")).toStrictEqual({ id: "from" });
    // Nothing is left under the old id, not even a key with no value.
    expect(reasons.colors.has("from")).toBe(false);
    expect(reasons.created.has("from")).toBe(false);
    expect(reasons.readBacks.has("from")).toBe(false);
    expect([...clipIgnoredParams(reasons, "from")]).toStrictEqual([]);
    expect(clipLandedNothing(reasons, "from")).toBe(false);
    expect(reported(reasons, "to")).toStrictEqual({
      id: "to",
      color: "#FF0000",
      start: 1,
      created: "l1",
      detail:
        "something; ignored; take lane l1 made on t0; start read back as shown, not as sent",
    });
    // The refusal went with the rest, and nothing else landed.
    expect(clipLandedNothing(reasons, "to")).toBe(true);
    expect([...clipIgnoredParams(reasons, "to")]).toStrictEqual(["notes"]);
  });

  it("gives the new id nothing it never had", () => {
    const reasons = newClipReasons();

    noteClipReason(reasons, "from", "something");
    moveClipReasons(reasons, "from", "to");

    expect(reported(reasons, "to")).toStrictEqual({
      id: "to",
      detail: "something",
    });
    expect([...clipIgnoredParams(reasons, "to")]).toStrictEqual([]);
    expect(clipLandedNothing(reasons, "to")).toBe(false);
    // Nor a key with no value for what it never had.
    expect(reasons.colors.has("to")).toBe(false);
    expect(reasons.created.has("to")).toBe(false);
    expect(reasons.readBacks.has("to")).toBe(false);
  });

  it("does nothing when the id is the same", () => {
    const reasons = newClipReasons();

    noteClipReason(reasons, "same", "something");
    moveClipReasons(reasons, "same", "same");

    expect(reported(reasons, "same")).toStrictEqual({
      id: "same",
      detail: "something",
    });
  });
});
