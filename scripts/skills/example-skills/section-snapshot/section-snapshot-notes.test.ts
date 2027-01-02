// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { formatNotation } from "#src/notation/barbeat/barbeat-format-notation.ts";
import { type NoteEvent } from "#src/notation/types.ts";
import {
  parseNotes,
  sameNotes,
} from "../../../../examples/skills/ableton-section-snapshot/lib/notes.mjs";
import {
  diff,
  restore,
  save,
} from "../../../../examples/skills/ableton-section-snapshot/section-snapshot.mjs";
import {
  fakeLive,
  type FakeTrack,
  writes,
} from "./section-snapshot-test-helpers.ts";

/** What a clip read prints, with its meter */
interface Printed {
  notes: string;
  timeSignature: string;
}

const note = (pitch: number, start: number, more = {}): NoteEvent => ({
  pitch,
  start_time: start,
  duration: 0.5,
  velocity: 100,
  ...more,
});

// Everything the notation carries: chords, steady and uneven hits, triplets,
// off-grid and early notes, velocity ranges both ways, and probability.
const BEAT: NoteEvent[] = [
  ...Array.from({ length: 16 }, (_, i) =>
    note(42, i * 0.25, { duration: 0.25 }),
  ),
  ...[0, 2, 4, 6].flatMap((t) => [note(36, t), note(48, t, { velocity: 64 })]),
  ...[0, 1, 2].map((i) => note(50, 8 + i / 3, { duration: 1 / 3 })),
  note(38, 1, { velocity: 80, velocity_deviation: 20 }),
  note(38, 3, { velocity: 90, velocity_deviation: -30 }),
  note(39, 3, { probability: 0.35, duration: 1.5 }),
  note(39, 5.1234, { duration: 0.7654 }),
  note(41, -0.25),
];

const printed = (
  notes: NoteEvent[],
  drumMode: boolean,
  timeSignature = "4/4",
): Printed => {
  const [timeSigNumerator, timeSigDenominator] = timeSignature
    .split("/")
    .map(Number);

  return {
    notes: formatNotation(notes, {
      timeSigNumerator,
      timeSigDenominator,
      drumMode,
    }),
    timeSignature,
  };
};

describe("section-snapshot notes", () => {
  it.each(["4/4", "6/8", "3/2"])(
    "are the same grouped by pitch or by time, in %s",
    (meter) => {
      const byTime = printed(BEAT, false, meter);
      const byPitch = printed(BEAT, true, meter);

      expect(byPitch.notes).not.toBe(byTime.notes);
      expect(sameNotes(byTime, byPitch)).toBe(true);
    },
  );

  it.each([
    ["pitch", { pitch: 40 }],
    ["start", { start_time: 3.05 }],
    ["length", { duration: 1.25 }],
    ["velocity", { velocity: 99 }],
    ["velocity range", { velocity_deviation: 5 }],
    ["probability", { probability: 0.36 }],
  ])("differ when one note has another %s", (_, change) => {
    const changed = BEAT.map((n) =>
      n.probability == null ? n : { ...n, ...change },
    );

    expect(sameNotes(printed(BEAT, false), printed(changed, true))).toBe(false);
  });

  it("differ when one is gone", () => {
    const rest = printed(BEAT.slice(1), true);

    expect(sameNotes(printed(BEAT, false), rest)).toBe(false);
  });

  it("are read with what they inherit", () => {
    const text = "v90 n/8 C3 v80-60 p0.5 E3 1|1,2 n/4t C1 2|1x3";

    expect(parseNotes(text, { num: 4, den: 4 })).toStrictEqual([
      ...[4, 4 + 2 / 3, 4 + 4 / 3].map((start) => ({
        pitch: 12,
        start,
        length: 2 / 3,
        velocity: 80,
        velocityTo: 60,
        probability: 0.5,
      })),
      ...[0, 1].map((start) => ({
        pitch: 36,
        start,
        length: 0.5,
        velocity: 90,
        velocityTo: 90,
        probability: 1,
      })),
      ...[0, 1].map((start) => ({
        pitch: 40,
        start,
        length: 0.5,
        velocity: 80,
        velocityTo: 60,
        probability: 0.5,
      })),
    ]);
  });

  it("are compared as text when they can't be read", () => {
    const odd = { notes: "v100 n/4 C3 @2=1", timeSignature: "4/4" };

    expect(parseNotes(odd.notes, { num: 4, den: 4 })).toBeNull();
    expect(sameNotes(odd, { ...odd, timeSignature: "3/4" })).toBe(true);
    expect(sameNotes(odd, { ...odd, notes: `${odd.notes} D3` })).toBe(false);
  });
});

describe("section-snapshot and a Drum Rack", () => {
  const dir = mkdtempSync(join(tmpdir(), "section-snapshot-notes-"));
  let n = 0;

  const saved = async (drumRack: boolean) => {
    const track: FakeTrack = {
      id: "1",
      name: "Beat",
      type: "midi",
      drumRack,
      clips: [
        {
          id: "10",
          name: "Groove",
          from: 16,
          to: 20,
          notes: "v100 n/8 C1 E1 1|1,3 v80-100 p0.5 D1 1|2,4 v90 p1 C1 1|2.5",
        },
      ],
    };
    const folder = join(dir, String(n++));

    vi.spyOn(process.stderr, "write").mockReturnValue(true);
    vi.spyOn(process, "cwd").mockReturnValue(dir);
    const live = fakeLive([track]);

    await save({ start: "5|1", end: "9|1", out: folder });

    return { folder, live, track, groove: track.clips[0]! };
  };

  afterEach(() => {
    vi.unstubAllGlobals();
    rmSync(dir, { recursive: true, force: true });
  });

  it.each([
    ["added", false],
    ["removed", true],
  ])("leaves a clip unchanged when one is %s", async (_, had) => {
    const { folder, live, track } = await saved(had);

    track.drumRack = !had;

    const { report } = await diff({ folder });

    expect(report.clips).toStrictEqual([]);
    expect(await restore({ folder })).toStrictEqual({ ok: true, restored: 0 });
    expect(writes(live)).toStrictEqual([]);
  });

  it("still sees and fixes a real change once one is added", async () => {
    const { folder, track, groove } = await saved(false);

    track.drumRack = true;
    Object.assign(groove, { notes: "C1 1|1", handEdited: true });

    const { report } = await diff({ folder });

    expect(report.clips).toStrictEqual([
      expect.objectContaining({ fields: { notes: "different" } }),
    ]);
    expect(await restore({ folder })).toStrictEqual(
      expect.objectContaining({ ok: true, restored: 1 }),
    );
    expect(track.clips).toStrictEqual([
      expect.objectContaining({ id: "10", handEdited: true }),
    ]);
  });
});
