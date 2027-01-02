// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { mkdtempSync, rmSync } from "node:fs";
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
  writes,
} from "./section-snapshot-test-helpers.ts";

const SECTION = { start: "5|1", end: "9|1" };

let dir: string;
let folder: string;
let live: FakeLive;

const keys = (): FakeTrack => live.tracks[0] as FakeTrack;

const clip = (name: string): FakeClip =>
  keys().clips.find((c) => c.name === name) as FakeClip;

const having = (expected: Record<string, unknown>): unknown =>
  expect.objectContaining(expected);

const saying = (text: string): unknown => expect.stringContaining(text);

const saveAs = async (name: string): Promise<string> => {
  const out = join(dir, name);

  await save({ ...SECTION, out });

  return out;
};

function remove(...names: string[]): void {
  keys().clips = keys().clips.filter((c) => !names.includes(c.name ?? ""));
}

function add(...clips: Array<Partial<FakeClip>>): void {
  keys().clips.push(...(clips as FakeClip[]));
}

/**
 * Move a clip as Producer Pal does, which gives it a new id
 * @param name - The clip
 * @param from - Where to, in quarter notes
 */
function move(name: string, from: number): void {
  const moved = clip(name);

  Object.assign(moved, {
    id: `${moved.id}-moved`,
    from,
    to: from + moved.to - moved.from,
  });
}

// The section is bars 5 to 9: quarters 16 to 32.
beforeEach(async () => {
  dir = mkdtempSync(join(tmpdir(), "section-snapshot-losses-"));
  vi.spyOn(process.stderr, "write").mockReturnValue(true);
  vi.spyOn(process, "cwd").mockReturnValue(dir);
  live = fakeLive([
    {
      id: "1",
      name: "Keys",
      type: "midi",
      clips: [
        { id: "10", name: "Verse", from: 0, to: 16, notes: "C3 1|1" },
        { id: "11", name: "Chords", from: 16, to: 24, notes: "E3 1|1" },
        { id: "12", name: "Stab", from: 24, to: 28, notes: "G3 1|1" },
        { id: "13", name: "Outro", from: 32, to: 48, notes: "A3 1|1" },
      ],
    },
    {
      id: "2",
      name: "Bass",
      type: "midi",
      clips: [{ id: "20", name: "Sub", from: 16, to: 32, notes: "C1 1|1" }],
    },
  ]);
  folder = await saveAs("snap");
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  rmSync(dir, { recursive: true, force: true });
});

describe("section-snapshot restore and muted clips", () => {
  it("keeps one added since, and so does the undo", async () => {
    add({ id: "14", name: "Riser", from: 28, to: 30, muted: true });
    clip("Chords").notes = "F3 1|1";
    const before = layout(keys());

    const report = await restore({ folder });

    expect(report).toStrictEqual(
      having({
        ok: false,
        stillDifferent: [
          {
            track: "Keys",
            at: "8|1",
            clip: "Riser",
            change: "new",
            muted: true,
          },
        ],
      }),
    );
    expect(layout(keys())).toStrictEqual(before);
    expect(await restore({ folder: report.undo })).toStrictEqual(
      having({ ok: true }),
    );
    expect(clip("Riser")).toStrictEqual(having({ id: "14", muted: true }));
  });

  it("keeps a saved one that was moved inside the section", async () => {
    clip("Stab").muted = true;
    const muted = await saveAs("muted");

    move("Stab", 28);
    const report = await restore({ folder: muted });

    expect(report).toStrictEqual(
      having({
        ok: false,
        stillDifferent: [
          having({ at: "7|1", clip: "Stab", change: "gone", muted: true }),
          having({ at: "8|1", clip: "Stab", change: "new", muted: true }),
        ],
      }),
    );
    expect(clip("Stab")).toStrictEqual(having({ id: "12-moved", from: 28 }));
    expect(await restore({ folder: report.undo })).toStrictEqual(
      having({ ok: true }),
    );
  });

  describe("when a saved one can't be put back", () => {
    const why =
      '"Keys" at 7|1: "Stab" can\'t be put back, because it was muted';
    let muted: string;

    beforeEach(async () => {
      clip("Stab").muted = true;
      muted = await saveAs("muted");
      delete clip("Stab").muted;
    });

    it("keeps it where it was moved after it was unmuted", async () => {
      move("Stab", 28);
      const before = structuredClone(keys().clips);

      const report = await restore({ folder: muted });

      expect(report).toStrictEqual(
        having({
          ok: false,
          stillDifferent: [
            having({ at: "7|1", clip: "Stab", change: "gone", muted: true }),
            having({ at: "8|1", clip: "Stab", change: "new" }),
          ],
          problems: [saying(why)],
        }),
      );
      expect(keys().clips).toStrictEqual(before);
      expect(await restore({ folder: report.undo })).toStrictEqual(
        having({ ok: true }),
      );
    });

    it("doesn't put another clip on top of it", async () => {
      remove("Chords");
      move("Stab", 20);
      const before = structuredClone(keys().clips);

      expect(await restore({ folder: muted })).toStrictEqual(
        having({
          ok: false,
          problems: [saying('"Stab" at 6|1 is in its place'), saying(why)],
        }),
      );
      expect(keys().clips).toStrictEqual(before);
    });

    it("keeps new clips, but not leftovers, if it was deleted", async () => {
      remove("Stab");
      add(
        { id: "14", name: "Riser", from: 28, to: 30 },
        { id: "15", name: "PPAL-SNAPSHOT-TEMP", from: 100, to: 104 },
      );
      live.calls.length = 0;

      expect(await restore({ folder: muted })).toStrictEqual(
        having({
          ok: false,
          stillDifferent: [
            having({ at: "7|1", clip: "Stab", change: "gone", muted: true }),
            having({ clip: "Riser", change: "new" }),
          ],
          problems: [saying(why)],
        }),
      );
      expect(layout(keys())).toStrictEqual([
        "Verse 0-16",
        "Chords 16-24",
        "Riser 28-30",
        "Outro 32-48",
      ]);
      expect(writes(live)).toStrictEqual(["ppal-delete"]);
      // The diffs before and after, the undo, and two rounds: it doesn't keep
      // trying.
      expect(
        live.calls.filter((c) => c.tool === "ppal-read-track"),
      ).toHaveLength(5);
    });
  });

  it("doesn't replace one that was muted since", async () => {
    Object.assign(clip("Chords"), { muted: true, notes: "F3 1|1" });

    expect(await restore({ folder })).toStrictEqual(
      having({
        ok: false,
        stillDifferent: [having({ fields: { muted: [null, true] } })],
      }),
    );
    expect(clip("Chords")).toStrictEqual(
      having({ id: "11", muted: true, notes: "v100 n/4 E3 1|1" }),
    );
  });

  it("doesn't make a clip on top of one", async () => {
    remove("Chords");
    add({ id: "14", name: "Riser", from: 20, to: 22, muted: true });
    const before = layout(keys());

    expect(await restore({ folder })).toStrictEqual(
      having({
        ok: false,
        problems: [saying('"Riser" at 6|1 is in its place')],
      }),
    );
    expect(layout(keys())).toStrictEqual(before);
  });

  it("doesn't lengthen a clip over one outside the section", async () => {
    Object.assign(clip("Stab"), { to: 36 });
    remove("Outro");
    const long = await saveAs("long");

    clip("Stab").to = 28;
    add({ id: "14", name: "Riser", from: 33, to: 34, muted: true });
    const before = layout(keys());

    expect(await restore({ folder: long })).toStrictEqual(
      having({ ok: false, problems: [saying("because it is muted")] }),
    );
    expect(layout(keys())).toStrictEqual(before);
    expect(clip("Stab").id).toBe("12");
  });
});

describe("section-snapshot restore of moved clips", () => {
  it.each([
    ["onto free space", 28],
    ["over part of its old place", 20],
  ])(
    "leaves the track alone when one moved %s can't be made",
    async (_, to) => {
      remove("Stab");
      const alone = await saveAs("alone");

      move("Chords", to);
      const before = structuredClone(keys().clips);

      live.fail = (tool) =>
        tool === "ppal-create-clip" ? "Live said no" : undefined;

      expect(await restore({ folder: alone })).toStrictEqual(
        having({ ok: false, problems: [saying("Live said no")] }),
      );
      expect(keys().clips).toStrictEqual(before);
    },
  );

  it("puts it back over its new place once it can be made", async () => {
    const before = layout(keys());

    remove("Stab");
    move("Chords", 20);

    expect(await restore({ folder })).toStrictEqual(having({ ok: true }));
    expect(layout(keys()).toSorted()).toStrictEqual(before.toSorted());
  });

  it("keeps it when another clip it was moved over can't be made", async () => {
    remove("Stab");
    move("Chords", 20);
    const before = structuredClone(keys().clips);

    live.fail = (tool, args) =>
      tool === "ppal-create-clip" && String(args.notes).includes("G3")
        ? "Live said no"
        : undefined;

    expect(await restore({ folder })).toStrictEqual(
      having({
        ok: false,
        problems: [
          saying('"Keys" at 7|1: ppal-create-clip failed: Live said no'),
          saying('"Chords" at 6|1 is in its place'),
        ],
      }),
    );
    expect(keys().clips).toStrictEqual(before);
  });

  describe("that swapped places", () => {
    beforeEach(() => {
      Object.assign(clip("Chords"), { from: 20, to: 28, handEdited: true });
      Object.assign(clip("Stab"), { from: 16, to: 20, handEdited: true });
    });

    it("moves both back, keeping what can't be read", async () => {
      expect(await restore({ folder })).toStrictEqual(having({ ok: true }));
      expect(clip("Chords")).toStrictEqual(
        having({ from: 16, to: 24, handEdited: true }),
      );
      expect(clip("Stab")).toStrictEqual(
        having({ from: 24, to: 28, handEdited: true }),
      );
    });

    it("puts both back as they were when one can't be finished", async () => {
      Object.assign(clip("Chords"), { to: 29, notes: "F3 1|1" });
      clip("Stab").color = "#FF0000";
      live.fail = (_, args) =>
        args.color === "#FFFFFF" ? "Live said no" : undefined;

      expect(await restore({ folder })).toStrictEqual(having({ ok: false }));
      expect(clip("Chords")).toStrictEqual(
        having({
          from: 20,
          to: 29,
          notes: "v100 n/4 F3 1|1",
          handEdited: true,
        }),
      );
      expect(clip("Stab")).toStrictEqual(
        having({ from: 16, to: 20, color: "#FF0000", handEdited: true }),
      );
      expect(keys().clips).toHaveLength(4);
    });

    it("says where both are when Producer Pal goes away", async () => {
      live.onWrite = () => {
        if (keys().clips.filter((c) => c.from >= 64).length === 2) {
          vi.stubGlobal("fetch", () => Promise.reject(new Error("refused")));
        }
      };

      const failed = restore({ folder });

      await expect(failed).rejects.toThrow(
        /"Stab" was left past the end of the song, at bar 20/,
      );
      await expect(failed).rejects.toThrow(
        /"Chords" was left past the end of the song, at bar 17/,
      );
      await expect(failed).rejects.toThrow(/Can't reach Producer Pal/);
    });
  });
});

describe("section-snapshot restore of a clip that can't be matched", () => {
  let green: string;

  beforeEach(async () => {
    clip("Chords").color = "#00FF00";
    green = await saveAs("green");
    live.refuse = (_, args) =>
      args.color == null ? undefined : "color not set: refused";
  });

  it("keeps the old clip, and says what Live said", async () => {
    Object.assign(clip("Chords"), { color: "#FF0000", handEdited: true });

    expect(await restore({ folder: green })).toStrictEqual(
      having({
        ok: false,
        stillDifferent: [
          having({
            fields: { color: ["#00FF00", "#FF0000"] },
            detail: "color not set: refused",
          }),
        ],
        problems: [saying("so the old stays")],
      }),
    );
    expect(clip("Chords")).toStrictEqual(
      having({ id: "11", color: "#FF0000", handEdited: true }),
    );
  });

  it("still makes a deleted one again, but deletes nothing for it", async () => {
    remove("Chords");
    add({ id: "14", name: "Riser", from: 28, to: 30 });

    expect(await restore({ folder: green })).toStrictEqual(
      having({
        ok: false,
        stillDifferent: [
          having({ clip: "Chords", fields: { color: ["#00FF00", "#FFFFFF"] } }),
          having({ clip: "Riser", change: "new" }),
        ],
      }),
    );
    expect(layout(keys())).toContain("Chords 16-24");
  });
});

describe("section-snapshot restore of some tracks", () => {
  it("makes an undo that leaves the others alone", async () => {
    clip("Chords").notes = "F3 1|1";
    const { undo } = await restore({ folder, tracks: ["Keys"] });
    const sub = live.tracks[1]?.clips[0] as FakeClip;

    sub.notes = "D1 1|1";

    expect(await restore({ folder: undo })).toStrictEqual(having({ ok: true }));
    expect(clip("Chords").notes).toBe("v100 n/4 F3 1|1");
    expect(sub.notes).toBe("D1 1|1");
  });

  it("isn't ok when a new track it was to clear keeps clips", async () => {
    const lead: FakeTrack = {
      id: "3",
      name: "Lead",
      type: "midi",
      clips: [{ id: "30", name: "Hook", from: 16, to: 20, muted: true }],
    };
    const clearing = { folder, "clear-new-tracks": true };

    live.tracks.push(lead);

    expect(await restore(clearing)).toStrictEqual(
      having({ ok: false, problems: [saying('"Hook" is muted')] }),
    );

    Object.assign(lead, { isFrozen: true });

    expect(await restore(clearing)).toStrictEqual(
      having({
        ok: false,
        newTracksStillPlaying: [{ track: "Lead", clips: 1 }],
        problems: [saying('"Lead" is frozen')],
      }),
    );
    expect(layout(lead)).toStrictEqual(["Hook 16-20"]);
  });
});
