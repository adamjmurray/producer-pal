// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

/**
 * E2E tests for copying part of a clip to the arrangement (`sourceStart`).
 *
 * The copy is trimmed front and back in Live, so only a real Set shows that
 * the piece that lands plays the content asked for.
 *
 * Uses: e2e-test-set (t8 = empty MIDI track; t5 = audio track)
 *
 * Run with: npm run e2e:mcp -- ppal-duplicate-source-range
 */
import { describe, expect, it } from "vitest";
import {
  callToolAndSettle,
  parseToolResult,
  parseToolResultWithWarnings,
  type ReadClipResult,
  setupMcpTestContext,
} from "../../../mcp-test-helpers.ts";
import {
  AUDIO_TRACK,
  DRUM_LOOP_8BAR_FILE,
  EMPTY_MIDI_TRACK,
} from "../../../e2e-test-set.ts";

const ctx = setupMcpTestContext({ once: true });

// One note at the top of each bar, so the notes say which bars a copy plays.
const BAR_NOTES = "C3 1|1 D3 2|1 E3 3|1 F3 4|1 G3 5|1 A3 6|1 B3 7|1 C4 8|1";

describe("duplicate a range of a clip to the arrangement", () => {
  it("copies bars 3-4 of an 8-bar session MIDI clip", async () => {
    const source = await createClip({
      path: `t${EMPTY_MIDI_TRACK}/s0`,
      notes: BAR_NOTES,
      length: "8bar",
      looping: false,
    });
    const copy = await duplicateRange(source.id, {
      toPath: `t${EMPTY_MIDI_TRACK}[9|1]`,
      sourceStart: "3|1",
      arrangementLength: "2bar",
    });
    const read = await readClip(copy.id);

    expect(read.path).toBe(`t${EMPTY_MIDI_TRACK}[9|1]`);
    // The clip keeps every note; its start and length say which bars play.
    expect(read.start).toBe("3|1");
    expect(read.arrangementLength).toBe("2bar");
    expect(read.looping).toBe(false);
  });

  it("runs to the clip's end when no length is given", async () => {
    const source = await createClip({
      path: `t${EMPTY_MIDI_TRACK}[17|1]`,
      notes: "C3 1|1 D3 2|1 E3 3|1 F3 4|1",
      length: "4bar",
    });
    const copy = await duplicateRange(source.id, {
      toPath: `t${EMPTY_MIDI_TRACK}[25|1]`,
      sourceStart: "2|1",
    });
    const read = await readClip(copy.id);

    expect(read.arrangementLength).toBe("3bar");
    expect(read.firstStart).toBe("2|1");

    // The source is whole.
    expect((await readClip(source.id)).arrangementLength).toBe("4bar");
  });

  it("wraps around the loop of a looping clip", async () => {
    const source = await createClip({
      path: `t${EMPTY_MIDI_TRACK}/s1`,
      notes: "C3 1|1 D3 2|1 E3 3|1 F3 4|1",
      length: "4bar",
      looping: true,
    });
    const copy = await duplicateRange(source.id, {
      toPath: `t${EMPTY_MIDI_TRACK}[33|1]`,
      sourceStart: "3|1",
      arrangementLength: "4bar",
    });
    const read = await readClip(copy.id);

    expect(read.arrangementLength).toBe("4bar");
    expect(read.looping).toBe(true);
    // Playback starts at bar 3 of a loop that still covers all four bars.
    expect(read.firstStart).toBe("3|1");
    expect(read.length).toBe("4bar");
  });

  it("says which notes the range's edges cut", async () => {
    const source = await createClip({
      path: `t${EMPTY_MIDI_TRACK}/s2`,
      notes: "2bar C3 2|1 1bar D3 3|1 2bar E3 4|1",
      length: "8bar",
      looping: false,
    });
    const copy = await duplicateRange(source.id, {
      toPath: `t${EMPTY_MIDI_TRACK}[41|1]`,
      sourceStart: "3|1",
      arrangementLength: "2bar",
    });

    expect(copy.detail).toContain(
      "1 note crossed the range's start and is left out",
    );
    expect(copy.detail).toContain(
      "1 note crossed the range's end and now ends there",
    );
  });

  it("copies bars 3-4 of a warped audio clip", async () => {
    const source = await createClip({
      path: `t${AUDIO_TRACK}/s0`,
      sampleFile: DRUM_LOOP_8BAR_FILE,
      warping: true,
    });
    const copy = await duplicateRange(source.id, {
      toPath: `t${AUDIO_TRACK}[101|1]`,
      sourceStart: "3|1",
      arrangementLength: "2bar",
    });
    const read = await readClip(copy.id);

    expect(read.arrangementLength).toBe("2bar");
    // A warped clip loops, so where it starts playing is its firstStart.
    expect(read.firstStart).toBe("3|1");
  });

  it("copies from partway into an unwarped audio clip", async () => {
    const source = await createClip({
      path: `t${AUDIO_TRACK}/s1`,
      sampleFile: DRUM_LOOP_8BAR_FILE,
      warping: false,
    });
    const copy = await duplicateRange(source.id, {
      toPath: `t${AUDIO_TRACK}[111|1]`,
      sourceStart: "3|1",
      arrangementLength: "2bar",
    });
    const read = await readClip(copy.id);

    expect(read.warping).toBe(false);
    expect(read.arrangementLength).toBe("2bar");
    expect(read.start).toBe("3|1");
  });
});

/**
 * @param args - ppal-create-clip args
 * @returns The created clip
 */
async function createClip(
  args: Record<string, unknown>,
): Promise<{ id: string }> {
  const result = await callToolAndSettle(ctx.client!, "ppal-create-clip", args);

  return parseToolResultWithWarnings<{ id: string }>(result).data;
}

/**
 * @param id - The source clip
 * @param args - The rest of the ppal-duplicate args
 * @returns The copy's entry
 */
async function duplicateRange(
  id: string,
  args: Record<string, unknown>,
): Promise<{ id: string; detail?: string }> {
  const result = await callToolAndSettle(ctx.client!, "ppal-duplicate", {
    type: "clip",
    id,
    ...args,
  });

  return parseToolResult<{ id: string; detail?: string }>(result);
}

/**
 * @param id - The clip to read
 * @returns The clip with its notes
 */
async function readClip(id: string): Promise<ReadClipResult> {
  const result = await callToolAndSettle(ctx.client!, "ppal-read-clip", {
    id,
    include: ["timing", "warp"],
  });

  return parseToolResultWithWarnings<ReadClipResult>(result).data;
}
