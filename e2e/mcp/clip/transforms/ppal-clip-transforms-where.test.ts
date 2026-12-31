// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

/**
 * E2E tests for where() predicate filtering and the `delete` shorthand
 * (alias for `v0`), neither of which had real-Ableton round-trip coverage:
 *  - where(note.* <cmp> N) selects notes by value during selection, AND-combined
 *    with a pitch/time selector.
 *  - `delete` desugars to `velocity = 0` (swept out by the deletion pass) and
 *    composes with selectors and where().
 *  - where() comparisons carry the same float tolerance as the positional
 *    selectors, so a predicate over a ratcheted note.start matches the boundary
 *    piece after the Live round-trip (companion to
 *    ppal-clip-transforms-ratchet.test.ts).
 *  - a time range from a whole bar to a beat (or back) selects exactly the
 *    notes it covers, and is refused when its end is unclear.
 *
 * Uses: e2e-test-set — t8 is the empty MIDI track.
 * See: e2e/live-sets/specs/e2e-test-set-spec.md
 *
 * Run with: npm run e2e:mcp -- ppal-clip-transforms-where
 */
import { describe, expect, it } from "vitest";
import { interpretNotation } from "#src/notation/barbeat/interpreter/barbeat-interpreter.ts";
import {
  getToolErrorMessage,
  parseToolResult,
  type UpdateClipResult,
} from "../../mcp-test-helpers.ts";
import { setupClipTransformTest } from "../helpers/ppal-clip-transforms-test-helpers.ts";

const { createMidiClip, readClipNotes, applyTransform } =
  setupClipTransformTest();

// Distinct pitches so a deleted note can be checked by pitch-token absence with
// no substring collisions (C3/E3/G3/B3 share no prefixes).
const MIXED = "v30 C3 1|1 v110 E3 1|2 v40 G3 1|3 v100 B3 1|4";

describe("ppal-update-clip where() predicate", () => {
  it("deletes notes below a velocity threshold via where() + delete", async () => {
    const clipId = await createMidiClip(0, MIXED);

    await applyTransform(clipId, "where(note.velocity < 50): delete");

    const notes = await readClipNotes(clipId);

    // Quiet notes (C3 v30, G3 v40) removed; loud notes (E3, B3) remain.
    expect(notes).toContain("E3");
    expect(notes).toContain("B3");
    expect(notes).not.toContain("C3");
    expect(notes).not.toContain("G3");
  });

  it("raises velocity of loud notes via a predicate (no delete)", async () => {
    const clipId = await createMidiClip(1, MIXED);

    await applyTransform(clipId, "where(note.velocity > 90): velocity += 20");

    const notes = await readClipNotes(clipId);

    // E3 110→127 (clamped), B3 100→120; quiet notes untouched. Assert velocity
    // and pitch tokens separately — the notation is state-based, so velocity is
    // only emitted on change and exact spacing isn't guaranteed.
    expect(notes).toContain("v127");
    expect(notes).toContain("v120");
    expect(notes).toContain("v30");
    expect(notes).toContain("E3");
    expect(notes).toContain("B3");
  });

  it("AND-combines a pitch selector with a predicate", async () => {
    const clipId = await createMidiClip(2, MIXED);

    // Only notes in C3-F3 AND below v50: C3 (v30) qualifies; G3 (v40) is out of
    // the pitch band, so it survives.
    await applyTransform(clipId, "C3-F3 where(note.velocity < 50): delete");

    const notes = await readClipNotes(clipId);

    expect(notes).not.toContain("C3");
    expect(notes).toContain("G3");
    expect(notes).toContain("E3");
    expect(notes).toContain("B3");
  });
});

describe("ppal-update-clip where() float tolerance over a ratcheted burst", () => {
  it("matches the boundary piece with where(note.start >= n/8)", async () => {
    // One 1-beat hat at 1|1. ratchet(6) splits it into pieces every 1/6 beat:
    // beats 0, 1/6, 2/6, 3/6, 4/6, 5/6. The k=3 piece is `3 * (1/6)` =
    // 0.49999999999999994 in IEEE-754 — a hair under the 0.5 beat that n/8
    // names. Without the shared comparison tolerance, `note.start >= n/8` drops
    // that piece (0.4999… >= 0.5 is false), accenting only 2 of the 3 pieces in
    // the window. The ratchet and the where() run as separate calls so the
    // second reads the ratcheted positions back from Live.
    const clipId = await createMidiClip(5, "v72 n/4 Gb1 1|1");

    await applyTransform(clipId, "ratchet(6)");

    const windowed = parseToolResult<UpdateClipResult>(
      await applyTransform(clipId, "where(note.start >= n/8): velocity = 127"),
    );

    // Pieces k=3,4,5 fall at beats >= 0.5 — all three accented.
    expect(windowed.transformed).toBe(3);

    const notes = await readClipNotes(clipId);

    expect(notes).toContain("v127"); // boundary + later pieces accented
    expect(notes).toContain("v72"); // earlier pieces untouched
  });
});

describe("ppal-update-clip where() function operand", () => {
  it("selects notes with a function call in the predicate (abs)", async () => {
    // Velocities 50, 95, 105, 40. `abs(note.velocity - 100) <= 10` picks the
    // notes within 10 of 100 — E3 (95) and G3 (105) — and leaves C3/B3 out.
    const clipId = await createMidiClip(
      6,
      "v50 C3 1|1 v95 E3 1|2 v105 G3 1|3 v40 B3 1|4",
    );

    const result = parseToolResult<UpdateClipResult>(
      await applyTransform(
        clipId,
        "where(abs(note.velocity - 100) <= 10): velocity = 127",
      ),
    );

    // Only the two near-100 notes matched.
    expect(result.transformed).toBe(2);

    const notes = await readClipNotes(clipId);

    // E3 and G3 pushed to 127; the out-of-band notes keep their velocities.
    expect(notes).toContain("v127");
    expect(notes).toContain("v50");
    expect(notes).toContain("v40");
    // 95/105 were the matched values — gone now that they read back as 127.
    expect(notes).not.toContain("v95");
    expect(notes).not.toContain("v105");
  });
});

describe("ppal-update-clip delete shorthand (alias for v0)", () => {
  it("clears a single lane with a pitch selector", async () => {
    const clipId = await createMidiClip(3, "v100 C3 E3 G3 1|1");

    await applyTransform(clipId, "E3: delete");

    const notes = await readClipNotes(clipId);

    expect(notes).not.toContain("E3");
    expect(notes).toContain("C3");
    expect(notes).toContain("G3");
  });

  it("clears the whole clip when used bare", async () => {
    const clipId = await createMidiClip(4, "v100 C3 D3 E3 1|1");

    await applyTransform(clipId, "delete");

    const notes = await readClipNotes(clipId);

    expect(notes).not.toContain("C3");
    expect(notes).not.toContain("D3");
    expect(notes).not.toContain("E3");
  });
});

describe("ppal-update-clip time range between a whole bar and a beat", () => {
  /** One note per beat for two bars. */
  const EVERY_BEAT = "v80 C3 1|1,2,3,4 2|1,2,3,4";

  /**
   * Read a clip's velocities.
   * @param clipId - The clip to read
   * @returns One velocity per note, in time order
   */
  async function velocities(clipId: string): Promise<number[]> {
    return interpretNotation(await readClipNotes(clipId), {
      timeSigNumerator: 4,
      timeSigDenominator: 4,
    })
      .toSorted((a, b) => a.start_time - b.start_time)
      .map((note) => note.velocity);
  }

  it.each([
    ["1|*-<2|3", "stops before 2|3", [10, 10, 10, 10, 10, 10, 80, 80]],
    ["1|3-2|*", "runs through bar 2", [80, 80, 10, 10, 10, 10, 10, 10]],
  ])("%s %s", async (range, _effect, expected) => {
    const clipId = await createMidiClip(7, EVERY_BEAT);

    const result = parseToolResult<UpdateClipResult>(
      await applyTransform(clipId, `${range}: velocity = 10`),
    );

    expect(result.transformed).toBe(6);
    expect(await velocities(clipId)).toStrictEqual(expected);
  });

  it.each([
    ["1|*-2|3", "1|*-<2|3", "1|*-2|*"],
    ["1|3-<2|*", "1|3-<2|1", "1|3-2|*"],
  ])(
    "refuses %s, offering both readings, and changes nothing",
    async (range, before, through) => {
      const clipId = await createMidiClip(7, EVERY_BEAT);
      const message = getToolErrorMessage(
        await applyTransform(clipId, `${range}: velocity = 10`),
      );

      expect(message).toContain(`it's unclear where ${range} ends`);
      expect(message).toContain(`"${before}" to stop before`);
      expect(message).toContain(`"${through}" to include all of bar 2`);
      expect(await velocities(clipId)).toStrictEqual(Array(8).fill(80));
    },
  );
});
