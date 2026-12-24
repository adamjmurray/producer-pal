// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

/**
 * E2E tests that a note edit keeps the note_id of every note it keeps. Live
 * drops a note's MPE when its id goes, and the Live API can't read MPE, so the
 * ids are what a test can check.
 *
 * Uses: e2e-test-set - t8 is the empty MIDI track.
 * Run with: npm run e2e:mcp -- ppal-update-clip-note-ids
 */
import { beforeEach, describe, expect, it } from "vitest";
import {
  parseToolResult,
  setConfig,
  setupMcpTestContext,
  sleep,
  type UpdateClipResult,
} from "../../../mcp-test-helpers.ts";
import { liveApi } from "../../helpers/arrangement-lane-test-helpers.ts";
import { createClipTransformHelpers } from "../../helpers/ppal-clip-transforms-test-helpers.ts";

const ctx = setupMcpTestContext();
const { createMidiClip } = createClipTransformHelpers(ctx);

beforeEach(async () => {
  await setConfig({ liveApiEnabled: true });
  await sleep(50);
});

interface LiveNote {
  note_id: number;
  pitch: number;
  start_time: number;
  duration: number;
  velocity: number;
}

/**
 * @param clipId - The clip
 * @returns Its notes as Live holds them, by start and then pitch
 */
async function readLiveNotes(clipId: string): Promise<LiveNote[]> {
  const { results } = await liveApi(ctx.client!, `id ${clipId}`, [
    { type: "call", method: "get_notes_extended", args: [0, 128, -64, 256] },
  ]);
  const { notes } = JSON.parse(results[0] as string) as { notes: LiveNote[] };

  return notes.toSorted(
    (a, b) => a.start_time - b.start_time || a.pitch - b.pitch,
  );
}

/**
 * Create a clip, edit it, and read it before and after.
 * @param sceneIndex - Slot for the clip, one per test
 * @param notes - The clip's notes
 * @param edit - The note params to update it with
 * @returns The clip's notes before and after, and the update's result
 */
async function editNotes(
  sceneIndex: number,
  notes: string,
  edit: Record<string, string>,
): Promise<{
  before: LiveNote[];
  after: LiveNote[];
  result: UpdateClipResult;
}> {
  const id = await createMidiClip(sceneIndex, notes);
  const before = await readLiveNotes(id);
  const result = parseToolResult<UpdateClipResult>(
    await ctx.client!.callTool({
      name: "ppal-update-clip",
      arguments: { id, ...edit },
    }),
  );

  await sleep(100);

  return { before, after: await readLiveNotes(id), result };
}

const idsOf = (notes: LiveNote[]): number[] => notes.map((n) => n.note_id);

describe("ppal-update-clip keeps note ids", () => {
  it.each([
    ["velocity", 7, "velocity = 90"],
    ["pitch", 8, "pitch += 12"],
    ["timing, onto the next note's place", 9, "timing += 1"],
    ["timing, partly over the next note", 10, "timing += 0.1"],
    ["duration", 11, "duration = 0.5"],
  ])("when a transform changes %s", async (_what, sceneIndex, transforms) => {
    // Repeated notes, so a shift lands each on the next one's old place
    const { before, after } = await editNotes(
      sceneIndex,
      "n/4 C3 1|1,2,3 E3 1|1",
      { transforms },
    );

    expect(before).toHaveLength(4);
    expect(idsOf(after)).toStrictEqual(idsOf(before));
    expect(after).not.toStrictEqual(before);
  });

  it("when a merge adds a note", async () => {
    const { before, after } = await editNotes(1, "n/4 C3 1|1 E3 1|2", {
      notes: "n/4 G3 1|3",
    });

    expect(after.slice(0, 2)).toStrictEqual(before);
    expect(after).toHaveLength(3);
  });

  it("when a merge adds a note that ends where triplets start", async () => {
    // The new note goes in after the ones it touches and overlaps, where a hair
    // of rounding could make Live delete them
    const { before, after } = await editNotes(2, "n/12 C3 1|1+n/12,1+n/6", {
      notes: "n/4 C3 1|1",
    });

    expect(before).toHaveLength(2);
    expect(after).toHaveLength(3);
    expect(after.slice(1)).toStrictEqual(before);
    expect(after[0]?.duration).toBeCloseTo(1 / 3);
  });

  it("when a merge overlaps a longer note, which is cut", async () => {
    const { before, after, result } = await editNotes(3, "n/1 C3 1|1", {
      notes: "n/4 C3 1|3",
    });

    expect(after).toHaveLength(2);
    expect(after[0]).toStrictEqual({ ...before[0], duration: 2 });
    expect(result.detail).toBe(
      "1 note shortened by the next note at the same pitch",
    );
  });

  it("when a merge restates a note with another velocity", async () => {
    const { before, after } = await editNotes(4, "v100 n/4 C3 1|1 E3 1|2", {
      notes: "v50 n/4 C3 1|1",
    });

    expect(idsOf(after)).toStrictEqual(idsOf(before));
    expect(after[0]?.velocity).toBe(50);
  });

  it("of the notes left when others are deleted and added", async () => {
    const { before, after, result } = await editNotes(
      5,
      "n/4 C3 1|1 D3 1|2 E3 1|3 F3 1|4",
      { preTransforms: "D3: delete\nE3: delete", notes: "n/4 G3 1|2" },
    );

    expect(result.noteCount).toBe(3);
    expect(after.map((n) => n.pitch)).toStrictEqual([60, 67, 65]);
    expect(after[0]).toStrictEqual(before[0]);
    expect(after[2]).toStrictEqual(before[3]);
  });

  it("of the notes a ratchet doesn't touch", async () => {
    const { before, after } = await editNotes(6, "n/4 C3 1|1 E3 1|2", {
      transforms: "C3: ratchet(2)",
    });

    expect(after).toHaveLength(3);
    expect(after[2]).toStrictEqual(before[1]);
    expect(idsOf(after)).not.toContain(before[0]?.note_id);
  });
});
