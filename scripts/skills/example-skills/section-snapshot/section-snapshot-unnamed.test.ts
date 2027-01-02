// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  restore,
  save,
} from "../../../../examples/skills/ableton-section-snapshot/section-snapshot.mjs";
import {
  type FakeClip,
  type FakeLive,
  fakeLive,
  type FakeTrack,
  layout,
} from "./section-snapshot-test-helpers.ts";

let dir: string;
let folder: string;
let live: FakeLive;

const track = (index: number): FakeTrack => live.tracks[index] as FakeTrack;

const keys = (): string[] => layout(track(0));

const clip = (id: string): FakeClip =>
  live.tracks.flatMap((t) => t.clips).find((c) => c.id === id) as FakeClip;

const having = (expected: Record<string, unknown>): unknown =>
  expect.objectContaining(expected);

const OK = having({ ok: true });

function remove(id: string): void {
  for (const t of live.tracks) {
    t.clips = t.clips.filter((c) => c.id !== id);
  }
}

// The section is bars 5 to 9: quarters 16 to 32. Clips 11 and 20 have no name.
beforeEach(async () => {
  dir = mkdtempSync(join(tmpdir(), "section-snapshot-unnamed-"));
  folder = join(dir, "snap");
  vi.spyOn(process.stderr, "write").mockReturnValue(true);
  vi.spyOn(process, "cwd").mockReturnValue(dir);

  const sampleFile = join(dir, "kick.wav");

  writeFileSync(sampleFile, "audio");
  live = fakeLive([
    {
      id: "1",
      name: "Keys",
      type: "midi",
      clips: [
        { id: "10", name: "Verse", from: 0, to: 16 },
        { id: "11", from: 16, to: 24, notes: "E3 1|1" },
        { id: "12", name: "Outro", from: 32, to: 48 },
      ],
    },
    {
      id: "2",
      name: "Drums",
      type: "audio",
      clips: [
        { id: "20", from: 16, to: 20, sampleFile, sampleQuarters: 64 },
        {
          id: "21",
          name: "Kick B",
          from: 20,
          to: 24,
          sampleFile,
          sampleQuarters: 64,
        },
      ],
    },
  ]);
  await save({ start: "5|1", end: "9|1", out: folder });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  rmSync(dir, { recursive: true, force: true });
});

describe("section-snapshot restore of unnamed clips", () => {
  it.each<[string, () => void, string[]]>([
    ["deleted", () => remove("11"), []],
    [
      "moved out of the section",
      () => Object.assign(clip("11"), { from: 60, to: 68 }),
      [" 60-68"],
    ],
    [
      "moved inside it, under a new id",
      () => Object.assign(clip("11"), { id: "99", from: 24, to: 32 }),
      [],
    ],
  ])("rebuilds one that was %s", async (_, change, elsewhere) => {
    change();

    expect(await restore({ folder })).toStrictEqual(
      having({
        ok: true,
        recreated: [{ track: "Keys", clip: "", at: "5|1" }],
      }),
    );
    expect(keys()).toStrictEqual([
      "Verse 0-16",
      " 16-24",
      "Outro 32-48",
      ...elsewhere,
    ]);
    expect(track(0).clips.find((c) => c.from === 16)?.notes).toBe(
      "v100 n/4 E3 1|1",
    );
  });

  it("corrects one that was named since, and says it keeps the name", async () => {
    Object.assign(clip("11"), {
      name: "Pad",
      notes: "F3 1|1",
      handEdited: true,
    });

    const report = await restore({ folder });

    expect(report).toStrictEqual(
      having({
        ok: false,
        stillDifferent: [having({ fields: { name: [null, "Pad"] } })],
      }),
    );
    expect(report).not.toHaveProperty("recreated");
    expect(clip("11")).toStrictEqual(
      having({ name: "Pad", notes: "v100 n/4 E3 1|1", handEdited: true }),
    );
  });

  it("rebuilds an audio clip once, though it gets its file's name", async () => {
    remove("20");

    expect(await restore({ folder })).toStrictEqual(
      having({
        ok: false,
        recreated: [{ track: "Drums", clip: "", at: "5|1" }],
        stillDifferent: [having({ fields: { name: [null, "kick"] } })],
      }),
    );
    expect(layout(track(1))).toStrictEqual(["kick 16-20", "Kick B 20-24"]);
  });

  it("tells two alike apart by where they are", async () => {
    const twins = join(dir, "twins");
    const chords = clip("11");

    track(0).clips.push({ ...chords, id: "14", from: 24, to: 32 });
    await save({ start: "5|1", end: "9|1", out: twins });
    remove("11");

    expect(await restore({ folder: twins })).toStrictEqual(OK);
    expect(keys()).toStrictEqual([
      "Verse 0-16",
      " 16-24",
      " 24-32",
      "Outro 32-48",
    ]);
    expect(track(0).clips.map((c) => c.id)).toContain("14");
  });

  it("can be undone with the snapshot it takes first", async () => {
    remove("11");
    track(0).clips.push({ id: "15", from: 20, to: 28, notes: "A3 1|1" });

    const { undo } = await restore({ folder });

    expect(await restore({ folder: undo })).toStrictEqual(OK);
    expect(keys()).toStrictEqual(["Verse 0-16", " 20-28", "Outro 32-48"]);
    expect(track(0).clips.find((c) => c.from === 20)?.notes).toBe(
      "v100 n/4 A3 1|1",
    );
  });

  it("clears a killed run's leftover, but no unnamed clip out there", async () => {
    remove("11");
    track(0).clips.push(
      { id: "16", from: 100, to: 104 },
      { id: "17", name: "PPAL-SNAPSHOT-TEMP", from: 120, to: 128 },
    );

    expect(await restore({ folder })).toStrictEqual(OK);
    expect(keys()).toStrictEqual([
      "Verse 0-16",
      " 16-24",
      "Outro 32-48",
      " 100-104",
    ]);
  });

  it("says when it left one past the end of the song", async () => {
    remove("11");

    // Live makes the clip, but the answer never comes.
    live.onWrite = () => {
      if (live.calls.at(-1)?.tool === "ppal-create-clip") {
        throw new Error("timed out");
      }
    };

    expect(await restore({ folder })).toStrictEqual(
      having({
        ok: false,
        leftPastTheEnd: [{ track: "Keys", at: "17|1" }],
      }),
    );
  });
});
