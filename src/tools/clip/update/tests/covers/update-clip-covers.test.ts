// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// Two clips of one call sent to the same spot: the earlier one's move is
// pointless, so it is left unwritten and says so, instead of being written and
// then reported deleted.

import { beforeEach, describe, expect, it, vi } from "vitest";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import {
  lookupMockObject,
  registerMockObject,
} from "#src/test/mocks/mock-registry.ts";
import { type ClipResult } from "#src/tools/clip/helpers/clip-results.ts";
import { updateClip } from "#src/tools/clip/update/update-clip.ts";
import {
  callsTo,
  FIRST,
  registerClip,
  SECOND,
  setUpTwoClips,
  TARGET_BEATS,
} from "./covers-test-helpers.ts";

describe("a clip a later clip of the call lands on top of", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("is left unwritten when the later one covers all of it", async () => {
    const track = setUpTwoClips([16, 16]);

    const result = (await updateClip({
      id: `${FIRST},${SECOND}`,
      arrangementStart: "17|1",
    })) as ClipResult[];

    expect(result).toStrictEqual([
      { id: FIRST, detail: "overwritten later in this call by t0[17|1]" },
      { id: "copy-1", path: "t0[17|1]" },
    ]);
    // Only the later clip was copied and cleared away.
    expect(callsTo(track, "duplicate_clip_to_arrangement")).toStrictEqual([
      [`id ${SECOND}`, TARGET_BEATS],
    ]);
    expect(callsTo(track, "delete_clip")).toStrictEqual([[`id ${SECOND}`]]);
  });

  // A slot sent beside arrangementStart is ignored, so the clip lands at the
  // start and covers it just the same.
  it("is left unwritten when the later one's slot toPath is ignored", async () => {
    const track = setUpTwoClips([16, 16]);

    const result = (await updateClip({
      id: `${FIRST},${SECOND}`,
      arrangementStart: "17|1",
      toPath: "t1/s0,t1/s1",
    })) as ClipResult[];

    expect(result[0]).toStrictEqual({
      id: FIRST,
      detail: "overwritten later in this call by t0[17|1]",
    });
    expect(callsTo(track, "duplicate_clip_to_arrangement")).toStrictEqual([
      [`id ${SECOND}`, TARGET_BEATS],
    ]);
  });

  // A toPath alone keeps each clip's own start, so both land at bar 1 of t1.
  it("is left unwritten when the later one's toPath alone puts it there", async () => {
    setUpTwoClips([16, 16]);
    registerClip(SECOND, 1, 0, 16);
    registerMockObject("track-1", {
      path: livePath.track(1),
      type: "Track",
      properties: { track_index: 1, has_midi_input: 1, is_frozen: 0 },
      methods: { duplicate_clip_to_arrangement: () => ["id", "copy-1"] },
    });

    const result = (await updateClip({
      id: `${FIRST},${SECOND}`,
      toPath: "t1,t1",
    })) as ClipResult[];

    expect(result[0]).toStrictEqual({
      id: FIRST,
      detail: "overwritten later in this call by t1[1|1]",
    });
    expect(result[1]).not.toHaveProperty("ok");
  });

  it("never says it was deleted, or that it failed", async () => {
    setUpTwoClips([16, 16]);

    const [first] = (await updateClip({
      id: `${FIRST},${SECOND}`,
      arrangementStart: "17|1",
    })) as ClipResult[];

    expect(first).not.toHaveProperty("deleted");
    expect(first).not.toHaveProperty("ok");
  });

  // The whole of the earlier target is left unwritten: what else it asked is
  // lost with the move, which is what last-wins means.
  it("is left unwritten with the rest of what it asked", async () => {
    setUpTwoClips([16, 16]);

    const result = (await updateClip({
      id: `${FIRST},${SECOND}`,
      arrangementStart: "17|1",
      name: "Lost,Kept",
    })) as ClipResult[];

    expect(result[0]).toStrictEqual({
      id: FIRST,
      detail: "overwritten later in this call by t0[17|1]",
    });
    expect(lookupMockObject(FIRST)?.set).not.toHaveBeenCalled();
  });

  it("is written and says it was cut short when the later one covers only part of it", async () => {
    const track = setUpTwoClips([16, 8]);

    const result = (await updateClip({
      id: `${FIRST},${SECOND}`,
      arrangementStart: "17|1",
    })) as ClipResult[];

    expect(callsTo(track, "duplicate_clip_to_arrangement")).toHaveLength(2);
    expect(result[0]).toStrictEqual(
      expect.objectContaining({
        detail: expect.stringContaining(
          "shortened by t0[17|1] later in this call",
        ),
      }),
    );
    expect(result[0]).not.toHaveProperty("ok");
  });

  // The move that was to replace it never happened, so nothing did.
  it("is ok:false when the move that was to replace it fails", async () => {
    const track = setUpTwoClips([16, 16], true);

    const result = (await updateClip({
      id: `${FIRST},${SECOND}`,
      arrangementStart: "17|1",
    })) as ClipResult[];

    expect(result).toStrictEqual([
      {
        id: FIRST,
        ok: false,
        detail: "not written: t0[17|1] was meant to replace it, but failed",
      },
      {
        id: SECOND,
        ok: false,
        detail:
          "not moved: Live made no copy at the destination, so the original was kept",
      },
    ]);
    expect(callsTo(track, "delete_clip")).toStrictEqual([]);
  });
});
