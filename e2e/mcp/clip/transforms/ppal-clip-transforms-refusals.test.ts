// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

/**
 * E2E tests for a bad transform argument: the same text is wrong for every
 * clip, so ppal-update-clip, ppal-create-clip and ppal-duplicate each refuse it
 * once, before any clip is touched.
 * Uses: e2e-test-set - t8 is the empty MIDI track.
 * Run with: npm run e2e:mcp -- ppal-clip-transforms-refusals
 */
import { describe, expect, it } from "vitest";
import {
  getToolErrorMessage,
  isToolError,
  setupMcpTestContext,
  sleep,
} from "../../mcp-test-helpers.ts";
import { EMPTY_MIDI_TRACK } from "../../e2e-test-set.ts";
import {
  createClipInSlot,
  createClipTransformHelpers,
} from "../helpers/ppal-clip-transforms-test-helpers.ts";

const ctx = setupMcpTestContext();
const { createMidiClip, readClipNotes } = createClipTransformHelpers(ctx);

const BAD_TRANSFORM = "ratchet(1)";
const REFUSAL = "ratchet() needs a count of 2 or more";

/**
 * Assert a tool call was refused with the transform's message.
 * @param result - The raw tool result
 * @param message - Text the refusal must contain
 */
function expectRefused(result: unknown, message = REFUSAL): void {
  expect(isToolError(result)).toBe(true);
  expect(getToolErrorMessage(result)).toContain(message);
}

/**
 * Assert the slot still holds no clip (or the scene was never made).
 * @param path - The slot's path
 */
async function expectNoClip(path: string): Promise<void> {
  await sleep(100);

  const read = await ctx.client!.callTool({
    name: "ppal-read-clip",
    arguments: { path },
  });

  expect(getToolErrorMessage(read)).toMatch(/no (clip|scene) at/);
}

describe("ppal-clip-transforms (bad argument refused up front)", () => {
  it("ppal-update-clip refuses it and leaves the clip alone", async () => {
    const clipId = await createMidiClip(92, "v80 C3 1|1");

    expectRefused(
      await ctx.client!.callTool({
        name: "ppal-update-clip",
        arguments: { id: clipId, name: "renamed", transforms: BAD_TRANSFORM },
      }),
    );
    // Still the one note, not ratcheted
    expect((await readClipNotes(clipId)).match(/C3/g)).toHaveLength(1);

    const read = await ctx.client!.callTool({
      name: "ppal-read-clip",
      arguments: { id: clipId },
    });

    expect(JSON.stringify(read)).not.toContain("renamed");
  });

  it("ppal-create-clip refuses it and creates no clip", async () => {
    const path = `t${EMPTY_MIDI_TRACK}/s93`;

    expectRefused(
      await ctx.client!.callTool({
        name: "ppal-create-clip",
        arguments: { path, notes: "C3 1|1", transforms: BAD_TRANSFORM },
      }),
    );
    await expectNoClip(path);
  });

  it("ppal-duplicate refuses it and makes no copy", async () => {
    const clipId = await createMidiClip(94, "v80 C3 1|1");
    const toPath = `t${EMPTY_MIDI_TRACK}/s95`;

    expectRefused(
      await ctx.client!.callTool({
        name: "ppal-duplicate",
        arguments: {
          type: "clip",
          id: clipId,
          toPath,
          transforms: BAD_TRANSFORM,
        },
      }),
    );
    await expectNoClip(toPath);
  });

  it("ppal-update-clip says a negative note value grid must be above 0", async () => {
    const clipId = await createMidiClip(91, "v80 C3 1|1");

    expectRefused(
      await ctx.client!.callTool({
        name: "ppal-update-clip",
        arguments: { id: clipId, transforms: "ratchet(-n/16)" },
      }),
      "ratchet() grid must be greater than 0",
    );
    // Still the one note, not ratcheted
    expect((await readClipNotes(clipId)).match(/C3/g)).toHaveLength(1);
  });

  it("ppal-update-clip points a syntax error at the failing token", async () => {
    const clipId = await createMidiClip(96, "v80 C3 1|1");
    const result = await ctx.client!.callTool({
      name: "ppal-update-clip",
      arguments: { id: clipId, transforms: "velocity = rand(1 2)" },
    });

    expect(isToolError(result)).toBe(true);
    expect(getToolErrorMessage(result)).toContain('near "2)"');
    expect(getToolErrorMessage(result)).toContain('expected ",", ")"');
    expect((await readClipNotes(clipId)).match(/C3/g)).toHaveLength(1);
  });

  it.each([
    ["a transform selector", "transforms", "0|1: velocity = 5"],
    ["a transform range bound", "transforms", "1|1-0|3: velocity = 5"],
    ["a split position", "transforms", "split(0|1)"],
    ["a note position", "notes", "v80 C3 0|1"],
    ["a bar copy", "notes", "@0=1"],
  ])(
    "ppal-update-clip steers bar 0 in %s to 1-indexed bars",
    async (_label, param, text) => {
      const clipId = await createMidiClip(99, "v80 C3 1|1");
      const result = await ctx.client!.callTool({
        name: "ppal-update-clip",
        arguments: { id: clipId, [param]: text },
      });

      expect(isToolError(result)).toBe(true);
      expect(getToolErrorMessage(result)).toContain(
        "bars are 1-indexed: the first bar is bar 1 (e.g. 1|1). Got bar 0.",
      );
      // Untouched: the one note, still at the downbeat
      expect(await readClipNotes(clipId)).toContain("1|1");
    },
  );

  it.each([
    ["swing", "timing += swing(0.3, n/8)", "timing +="],
    ["quant", "timing -= quant(n/16)", "timing -="],
  ])(
    "ppal-update-clip refuses %s() under a compound operator",
    async (fn, transforms, op) => {
      const clipId = await createMidiClip(97, "v80 C3 2|1");

      expectRefused(
        await ctx.client!.callTool({
          name: "ppal-update-clip",
          arguments: { id: clipId, transforms },
        }),
        `${fn}() returns the new start, so use "timing = ${fn}(...)", not "${op}"`,
      );
      // Still at beat 2, not slid later
      expect(await readClipNotes(clipId)).toContain("2|1");
    },
  );

  it.each([
    [
      "timing = swing(0.56)",
      "swing amount is a delay in beats and must be under the grid (0.5 beats); for 56% swing, use 0.06",
    ],
    [
      "timing = swing(0.5)",
      "swing amount is a delay in beats and must be under the grid (0.5 beats); 0 is straight (MPC 50%)",
    ],
    ["timing = swing(0.1, -n/8)", "swing() grid must be greater than 0"],
    ["timing = quant(-n/8)", "quant() grid must be greater than 0"],
  ])(
    "ppal-update-clip refuses a swing amount at or past its grid, or a swing/quant grid of 0 or less: %s",
    async (transforms, message) => {
      const clipId = await createMidiClip(98, "v80 C3 1|1.5");

      expectRefused(
        await ctx.client!.callTool({
          name: "ppal-update-clip",
          arguments: { id: clipId, transforms },
        }),
        message,
      );
      // Still on the off-beat, not moved
      expect(await readClipNotes(clipId)).toContain("1|1.5");
    },
  );

  it.each([
    [
      "velocity = 80 + 30*sin(note.start * 6.28318530718)",
      "sin() period is a cycle length (e.g. sin(n/4) or sin(1bar)), not radians, so it can't use note.start; the wave already follows each note's start, so leave note.start out, phase included",
    ],
    [
      "velocity = 90 + 20 * cos(note.pitch + 0.5)",
      "cos() period is a cycle length (e.g. cos(n/4) or cos(1bar)), not radians, so it can't use note.pitch; for per-note variation, put it in the phase (2nd argument) as a fraction of a cycle, e.g. cos(1bar, note.pitch / 12): a whole number shifts nothing",
    ],
  ])(
    "ppal-update-clip refuses a waveform period that uses a note property: %s",
    async (transforms, message) => {
      const clipId = await createMidiClip(99, "v80 C3 1|1");

      expectRefused(
        await ctx.client!.callTool({
          name: "ppal-update-clip",
          arguments: { id: clipId, transforms },
        }),
        message,
      );
      // Velocity untouched
      expect(await readClipNotes(clipId)).toContain("v80");
    },
  );
});

describe("ppal-clip-transforms (audio-only param on a 6/8 MIDI clip)", () => {
  it("ppal-update-clip refuses it when the range only fits the clip's meter", async () => {
    const clipId = await createClipInSlot(ctx, `t${EMPTY_MIDI_TRACK}/s90`, {
      notes: "v80 C3 1|5",
      timeSignature: "6/8",
    });
    const before = await readClipNotes(clipId);

    // Beat 5 is past the end of a 4/4 bar, but not of a 6/8 one.
    expectRefused(
      await ctx.client!.callTool({
        name: "ppal-update-clip",
        arguments: { id: clipId, transforms: "1|5-1|*: gain = -6" },
      }),
      "gain ignored: the clip is MIDI",
    );
    expect(await readClipNotes(clipId)).toBe(before);
  });
});
