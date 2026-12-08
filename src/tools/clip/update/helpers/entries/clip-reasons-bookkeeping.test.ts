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
} from "./clip-reasons.ts";

describe("clip reasons - a fresh collector", () => {
  it("has said nothing, and has not stalled listing envelopes", () => {
    const reasons = newClipReasons();

    expect(reasons.envelopeReads).toStrictEqual({ stalled: false });
    expect(reasons.said.size).toBe(0);
    expect(reasons.refused.size).toBe(0);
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
    expect(reasons.created.get("c")).toStrictEqual({
      lanes: "l1-l2",
      trackIndex: 3,
    });
    expect(clipLandedNothing(reasons, "c")).toBe(false);
  });

  it("keeps no read-back entry for a write that had nothing to show", () => {
    const reasons = newClipReasons();

    noteClipReadBack(reasons, "c", {});

    expect(reasons.readBacks.has("c")).toBe(false);

    noteClipReadBack(reasons, "c", { start: 1 });
    noteClipReadBack(reasons, "c", { length: 2 });

    expect(reasons.readBacks.get("c")).toStrictEqual({ start: 1, length: 2 });
  });

  it("keeps no color for a clip whose color landed as asked", () => {
    const reasons = newClipReasons();

    noteClipColor(reasons, "c", { detail: "color is not in the palette" });

    expect(reasons.colors.has("c")).toBe(false);
    expect(reasons.said.get("c")).toStrictEqual([
      "color is not in the palette",
    ]);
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

    expect(reasons.said.has("from")).toBe(false);
    expect(reasons.ignoredParams.has("from")).toBe(false);
    expect(reasons.colors.has("from")).toBe(false);
    expect(reasons.created.has("from")).toBe(false);
    expect(reasons.readBacks.has("from")).toBe(false);
    expect(reasons.refused.has("from")).toBe(false);
    expect(reasons.colors.get("to")).toBe("#FF0000");
    expect(reasons.created.get("to")).toStrictEqual({
      lanes: "l1",
      trackIndex: 0,
    });
    expect(reasons.readBacks.get("to")).toStrictEqual({ start: 1 });
    expect(reasons.refused.has("to")).toBe(true);
    expect([...clipIgnoredParams(reasons, "to")]).toStrictEqual(["notes"]);
  });

  it("gives the new id nothing it never had", () => {
    const reasons = newClipReasons();

    noteClipReason(reasons, "from", "something");
    moveClipReasons(reasons, "from", "to");

    expect(reasons.said.get("to")).toStrictEqual(["something"]);
    expect(reasons.ignoredParams.has("to")).toBe(false);
    expect(reasons.colors.has("to")).toBe(false);
    expect(reasons.created.has("to")).toBe(false);
    expect(reasons.readBacks.has("to")).toBe(false);
    expect(reasons.refused.has("to")).toBe(false);
  });

  it("does nothing when the id is the same", () => {
    const reasons = newClipReasons();

    noteClipReason(reasons, "same", "something");
    moveClipReasons(reasons, "same", "same");

    expect(reasons.said.get("same")).toStrictEqual(["something"]);
  });
});
