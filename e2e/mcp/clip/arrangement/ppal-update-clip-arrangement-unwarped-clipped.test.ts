// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

/**
 * E2E tests for resizing an unwarped audio clip that spans less than its
 * sample.
 *
 * With Live's "Loop/Warp Short Samples" on Auto, an unwarped clip made 6 bars
 * before another clip is created at its warped length (8 bars) while its markers
 * still cover the whole 9-bar sample. With the setting unwarped, it is made 9
 * bars long, so the tests lay a clip over its ninth bar for the same result. A
 * resize that converted seconds to beats at span / markers landed a 2-bar ask
 * at 2 bars and a quarter note. Read-back is the oracle.
 *
 * Take lanes are append-only, so every test depends on setupMcpTestContext()
 * reopening the Live Set between tests to reset state (no `once`).
 *
 * Uses: e2e-test-set t5 "Audio 2" (empty, at 108 BPM) with the 8-bar drum loop
 *
 * Run with: npm run e2e:mcp -- ppal-update-clip-arrangement-unwarped-clipped
 */
import { describe, expect, it } from "vitest";
import { AUDIO_TRACK, DRUM_LOOP_8BAR_FILE } from "../../e2e-test-set.ts";
import { setupMcpTestContext } from "../../mcp-test-helpers.ts";
import {
  createClipAndSettle,
  duplicateClipAndSettle,
  readClipFully,
  updateClip,
} from "../helpers/clip-io-test-helpers.ts";

const ctx = setupMcpTestContext();

const AUDIO = `t${AUDIO_TRACK}`;

/**
 * An audio clip from the 8-bar loop.
 * @param path - Where it goes
 * @param warping - Whether it is warped
 * @returns The created clip
 */
function makeLoop(path: string, warping: boolean): Promise<{ id: string }> {
  return createClipAndSettle(ctx.client!, {
    path,
    sampleFile: DRUM_LOOP_8BAR_FILE,
    warping,
  });
}

/**
 * Make an unwarped clip that spans less than its sample, whichever way Live's
 * "Loop/Warp Short Samples" is set.
 * @param lane - "" for the main lane, or "/l0" for the first take lane
 * @returns The unwarped clip's id
 */
async function makeClippedClip(lane: string): Promise<string> {
  await makeLoop(`${AUDIO}${lane}[27|1]`, true);

  const made = await makeLoop(`${AUDIO}${lane}[21|1]`, false);
  const { id } = made;
  let clip = await readClipFully(ctx.client!, { id });

  if (clip.arrangementLength === "9bar") {
    await makeLoop(`${AUDIO}${lane}[29|1]`, true);
    clip = await readClipFully(ctx.client!, { id });
  } else {
    // create-clip says so itself: the sample's length, and the shorter span.
    expect(made).toStrictEqual(
      expect.objectContaining({ length: "9bar", arrangementLength: "8bar" }),
    );
  }

  // The whole point: it spans 8 bars of a 9-bar sample.
  expect(clip.arrangementLength).toBe("8bar");
  expect(clip.warping).toBe(false);

  return id;
}

describe("arrangementLength on an unwarped clip that spans less than its sample", () => {
  it.each([
    ["the main lane", ""],
    ["a take lane", "/l0"],
  ])("shortens a clip on %s to the length asked for", async (_, lane) => {
    const id = await makeClippedClip(lane);

    await updateClip(ctx.client!, id, { arrangementLength: "2bar" });

    const clip = await readClipFully(ctx.client!, { id });

    expect(clip.arrangementLength).toBe("2bar");
  });

  it("copies an unwarped 9-bar clip onto a take lane at the length asked for", async () => {
    const source = await makeLoop(`${AUDIO}[1|1]`, false);

    await makeLoop(`${AUDIO}/l0[27|1]`, true);

    const copy = await duplicateClipAndSettle(ctx.client!, source.id, {
      toPath: `${AUDIO}/l0[21|1]`,
      arrangementLength: "2bar",
    });
    const clip = await readClipFully(ctx.client!, { id: copy.id });

    expect(clip.arrangementLength).toBe("2bar");
  });

  // +12 semitones plays a clip twice as fast, so a second of sample covers half
  // the beats: the 9-bar sample is 4.5 bars long.
  it.each([
    ["alone on the main lane", false],
    ["made before another clip", true],
  ])("resizes a clip transposed up an octave, %s", async (_, clipped) => {
    const id = clipped
      ? await makeClippedClip("")
      : (await makeLoop(`${AUDIO}[21|1]`, false)).id;

    await updateClip(ctx.client!, id, { pitchShift: 12 });
    await updateClip(ctx.client!, id, { arrangementLength: "2bar" });
    expect((await readClipFully(ctx.client!, { id })).arrangementLength).toBe(
      "2bar",
    );

    await updateClip(ctx.client!, id, { arrangementLength: "4bar" });
    expect((await readClipFully(ctx.client!, { id })).arrangementLength).toBe(
      "4bar",
    );
  });
});
