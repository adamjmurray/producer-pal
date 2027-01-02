// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import {
  mkdirSync,
  mkdtempSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  lengthInQuarters,
  positionInQuarters,
} from "../../../../examples/skills/ableton-section-snapshot/lib/time.mjs";
import {
  diff,
  parseArgs,
  restore,
  save,
} from "../../../../examples/skills/ableton-section-snapshot/section-snapshot.mjs";
import {
  type FakeClip,
  type FakeLive,
  fakeLive,
  type FakeSend,
  type FakeTrack,
  layout,
  writes,
} from "./section-snapshot-test-helpers.ts";

const METER = { num: 4, den: 4 };

let dir: string;
let folder: string;
let kick: string;
let live: FakeLive;

/**
 * @param name - The track's name
 * @returns The track in the fake Set
 */
function track(name: string): FakeTrack {
  return live.tracks.find((t) => t.name === name) as FakeTrack;
}

/**
 * @param name - The clip's name
 * @returns The clip in the fake Set
 */
function clip(name: string): FakeClip {
  return live.tracks
    .flatMap((t) => t.clips)
    .find((c) => c.name === name) as FakeClip;
}

/**
 * @param expected - The fields to check; a report has others
 * @returns A matcher
 */
function having(expected: Record<string, unknown>): unknown {
  return expect.objectContaining(expected);
}

const OK = having({ ok: true });

// Bars 5 to 9: quarters 16 to 32. "Verse" and "Outro" are outside it.
beforeEach(async () => {
  dir = mkdtempSync(join(tmpdir(), "section-snapshot-"));
  folder = join(dir, "snap");
  kick = join(dir, "kick.wav");
  writeFileSync(kick, "audio");
  vi.spyOn(process.stderr, "write").mockReturnValue(true);
  vi.spyOn(process, "cwd").mockReturnValue(dir);

  const audio = { sampleFile: kick, sampleQuarters: 64 };

  live = fakeLive([
    {
      id: "1",
      name: "Keys",
      type: "midi",
      clips: [
        { id: "10", name: "Verse", from: 0, to: 16, notes: "C3 1|1" },
        { id: "11", name: "Chords", from: 16, to: 24, notes: "E3 1|1" },
        { id: "12", name: "Outro", from: 32, to: 48, notes: "G3 1|1" },
      ],
    },
    {
      id: "2",
      name: "Drums",
      type: "audio",
      clips: [
        { id: "20", name: "Kick A", from: 16, to: 20, ...audio },
        { id: "21", name: "Kick B", from: 20, to: 24, gainDb: -3, ...audio },
        { id: "22", name: "Kick C", from: 32, to: 36, ...audio },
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

describe("section-snapshot diff", () => {
  it("finds nothing when nothing changed, and changes nothing", async () => {
    const { report } = await diff({ folder });

    expect(report).toStrictEqual(having({ same: true, clips: [], mixer: [] }));
    expect(writes(live)).toStrictEqual([]);
  });

  it("reports changed, gone and new clips in the section only", async () => {
    clip("Verse").notes = "D3 1|1";
    clip("Kick B").gainDb = -9;
    track("Keys").clips = track("Keys").clips.filter((c) => c.id !== "11");
    track("Keys").clips.push({ id: "13", name: "Riser", from: 28, to: 30 });

    const { report } = await diff({ folder });

    expect(report.clips).toStrictEqual([
      { track: "Keys", at: "5|1", clip: "Chords", change: "gone" },
      { track: "Keys", at: "8|1", clip: "Riser", change: "new" },
      {
        track: "Drums",
        at: "6|1",
        clip: "Kick B",
        change: "changed",
        fields: { gainDb: [-3, -9] },
      },
    ]);
  });

  it("ignores a fader with automation, which moves with the playhead", async () => {
    Object.assign(track("Keys"), { gainDb: -20, automation: ["gainDb"] });
    track("Drums").gainDb = -6;

    const { report } = await diff({ folder });

    expect(report.mixer).toStrictEqual([
      { track: "Drums", fields: { gainDb: [0, -6] } },
    ]);
  });

  it("refuses a Set in another meter", async () => {
    live.timeSignature = "3/4";

    await expect(diff({ folder })).rejects.toThrow("different places");
  });
});

describe("section-snapshot restore", () => {
  it("fixes a clip in place, keeping what can't be read", async () => {
    Object.assign(clip("Chords"), { notes: "F3 1|1", handEdited: true });

    const report = await restore({ folder });

    expect(report).toStrictEqual(having({ ok: true, restored: 1 }));
    expect(clip("Chords")).toStrictEqual(
      having({ id: "11", notes: "v100 n/4 E3 1|1", handEdited: true }),
    );
  });

  it("rebuilds a deleted clip without touching the ones after it", async () => {
    const before = layout(track("Drums"));

    track("Drums").clips = track("Drums").clips.filter((c) => c.id !== "20");

    const report = await restore({ folder });

    expect(report).toStrictEqual(
      having({
        ok: true,
        recreated: [{ track: "Drums", clip: "Kick A", at: "5|1" }],
      }),
    );
    expect(layout(track("Drums"))).toStrictEqual(before);
    expect(clip("Kick C").id).toBe("22");
  });

  it("undoes a whole rewrite of the section", async () => {
    const before = live.tracks.map(layout);

    track("Keys").clips = [
      ...track("Keys").clips.filter((c) => c.id !== "11"),
      { id: "13", name: "New chords", from: 16, to: 32, notes: "A3 1|1" },
    ];
    Object.assign(clip("Kick A"), { from: 24, to: 28 });
    Object.assign(clip("Kick B"), { from: 16, to: 18, gainDb: 2 });

    expect(await restore({ folder })).toStrictEqual(OK);
    expect(live.tracks.map(layout)).toStrictEqual(before);
    expect(clip("Kick B").gainDb).toBe(-3);
  });

  it("keeps the outside part of a new clip that crosses an edge", async () => {
    track("Keys").clips = track("Keys").clips.filter((c) => c.id === "11");
    track("Keys").clips.push({ id: "13", name: "Drone", from: 28, to: 40 });

    expect(await restore({ folder })).toStrictEqual(OK);
    expect(layout(track("Keys"))).toStrictEqual([
      "Chords 16-24",
      "Drone 32-40",
    ]);
  });

  it("leaves a clip that was moved out of the section where it went", async () => {
    Object.assign(clip("Chords"), { from: 60, to: 68 });

    expect(await restore({ folder })).toStrictEqual(OK);
    expect(layout(track("Keys"))).toContain("Chords 60-68");
    expect(layout(track("Keys"))).toContain("Chords 16-24");
  });

  it("can be undone with the snapshot it takes first", async () => {
    clip("Chords").notes = "F3 1|1";
    const { undo } = await restore({ folder });

    await restore({ folder: undo });

    expect(clip("Chords").notes).toBe("v100 n/4 F3 1|1");
  });

  it("puts a name with a comma back as one name", async () => {
    clip("Chords").name = "Pads, wide";
    const second = join(dir, "second");

    await save({ start: "5|1", end: "9|1", out: second });
    clip("Pads, wide").name = "x";
    await restore({ folder: second });

    expect(clip("Pads, wide").id).toBe("11");
  });

  it("doesn't rebuild a muted clip, which would play", async () => {
    clip("Chords").muted = true;
    const second = join(dir, "second");

    await save({ start: "5|1", end: "9|1", out: second });
    track("Keys").clips = track("Keys").clips.filter((c) => c.id !== "11");
    const report = await restore({ folder: second });

    expect(report).toStrictEqual(
      having({
        ok: false,
        stillDifferent: [having({ clip: "Chords", change: "gone" })],
      }),
    );
    expect(clip("Chords")).toBeUndefined();
  });

  it("changes the mixer only when asked", async () => {
    clip("Chords").notes = "F3 1|1";
    track("Drums").gainDb = -6;

    expect(await restore({ folder })).toStrictEqual(
      having({
        ok: true,
        mixerNotRestored: [{ track: "Drums", fields: { gainDb: [0, -6] } }],
      }),
    );
    expect(track("Drums").gainDb).toBe(-6);

    expect(await restore({ folder, mixer: true })).toStrictEqual(OK);
    expect(track("Drums").gainDb).toBe(0);
  });

  it("empties the section on new tracks only when asked", async () => {
    live.tracks.push({
      id: "3",
      name: "Lead",
      type: "midi",
      clips: [{ id: "30", name: "Hook", from: 12, to: 40 }],
    });

    expect(await restore({ folder })).toStrictEqual(
      having({ newTracksStillPlaying: [{ track: "Lead", clips: 1 }] }),
    );
    expect(layout(track("Lead"))).toStrictEqual(["Hook 12-40"]);

    await restore({ folder, "clear-new-tracks": true });

    expect(layout(track("Lead"))).toStrictEqual(["Hook 12-16", "Hook 32-40"]);
  });

  it.each([
    [
      "a missing track",
      () => (track("Drums").name = "Beat"),
      /no track to match "Drums"/,
    ],
    [
      "a frozen track",
      () => (track("Drums").isFrozen = true),
      /"Drums" must be unfrozen/,
    ],
    ["a missing sample", () => rmSync(kick), /kick\.wav/],
  ])("changes nothing when it finds %s", async (_, change, message) => {
    // Neither the sample nor the Set can supply it once the clips are gone.
    track("Drums").clips = [];
    change();

    await expect(restore({ folder })).rejects.toThrow(message);
    expect(writes(live)).toStrictEqual([]);
  });

  it("reports a clip Live refuses, and still does the others", async () => {
    clip("Chords").notes = "F3 1|1";
    track("Drums").clips = track("Drums").clips.filter((c) => c.id !== "20");
    live.fail = (tool) =>
      tool === "ppal-create-clip" ? "Live said no" : undefined;

    const report = await restore({ folder });

    expect(report).toStrictEqual(
      having({
        ok: false,
        stillDifferent: [having({ clip: "Kick A", change: "gone" })],
      }),
    );
    expect(report.problems[0]).toContain("Live said no");
    expect(clip("Chords").notes).toBe("v100 n/4 E3 1|1");
  });

  it("finishes an interrupted restore when run again", async () => {
    const before = layout(track("Drums"));
    const interrupt = new AbortController();

    track("Drums").clips = [clip("Kick C")];
    live.onWrite = () => interrupt.abort();

    await expect(
      restore({ folder }, { signal: interrupt.signal }),
    ).rejects.toThrow(/partly restored/);

    expect(await restore({ folder })).toStrictEqual(OK);
    expect(layout(track("Drums"))).toStrictEqual(before);
  });
});

describe("section-snapshot restore safety", () => {
  const second = async (): Promise<string> => {
    const out = join(dir, "second");

    await save({ start: "5|1", end: "9|1", out });

    return out;
  };

  it("changes nothing in a Set with another name", async () => {
    live.name = "Other song";
    clip("Chords").notes = "F3 1|1";

    await expect(restore({ folder })).rejects.toThrow(
      /Nothing was changed: the open Set is "Other song"/,
    );
    expect(writes(live)).toStrictEqual([]);
  });

  it("restores into a renamed Set when told to", async () => {
    live.name = "Song v2";
    clip("Chords").notes = "F3 1|1";

    expect(await restore({ folder, "set-renamed": true })).toStrictEqual(OK);
    expect(clip("Chords").notes).toBe("v100 n/4 E3 1|1");
  });

  it("can't tell unnamed Sets apart, so changes nothing", async () => {
    live.name = undefined;
    const unnamed = await second();

    clip("Chords").notes = "F3 1|1";

    await expect(restore({ folder: unnamed })).rejects.toThrow(
      /an unnamed Set/,
    );
  });

  it("doesn't lengthen a moved clip over what follows the section", async () => {
    Object.assign(clip("Chords"), { from: 30, to: 32, handEdited: true });

    expect(await restore({ folder })).toStrictEqual(OK);
    expect(layout(track("Keys"))).toStrictEqual([
      "Verse 0-16",
      "Chords 16-24",
      "Outro 32-48",
    ]);
    expect(clip("Chords")).toStrictEqual(having({ handEdited: true }));
  });

  it("switches warping back without cutting the clips after it", async () => {
    const before = layout(track("Drums"));

    clip("Kick A").warping = false;

    expect(await restore({ folder })).toStrictEqual(OK);
    expect(layout(track("Drums"))).toStrictEqual(before);
    expect(clip("Kick C").id).toBe("22");
  });

  it("gives an unwarped clip its whole length back after a cut", async () => {
    const unwarped = join(dir, "unwarped");

    clip("Kick A").warping = false;
    await save({ start: "5|1", end: "9|1", out: unwarped });
    clip("Kick A").to -= 2;

    expect(await restore({ folder: unwarped })).toStrictEqual(OK);
    expect(clip("Kick A")).toStrictEqual(having({ length: "n4/4" }));
  });

  it("puts a clip back where it was when it can't be finished", async () => {
    Object.assign(clip("Chords"), { from: 24, to: 26, name: "Moved" });
    live.fail = (_, args) =>
      args.name === "Chords" && args.toPath == null
        ? "Live said no"
        : undefined;

    const report = await restore({ folder });

    expect(report).toStrictEqual(having({ ok: false, restored: 0 }));
    expect(layout(track("Keys"))).toContain("Moved 24-26");
  });

  it("doesn't take a refused move for a finished one", async () => {
    Object.assign(clip("Chords"), { from: 24, to: 26 });
    live.refuse = (_, args) =>
      args.toPath === "[5|1]" ? "not moved: refused" : undefined;

    const report = await restore({ folder });

    expect(report).toStrictEqual(
      having({
        ok: false,
        problems: [expect.stringContaining("not moved: refused")],
      }),
    );
    expect(layout(track("Keys"))).toContain("Chords 24-26");
  });

  // So that it has to be made again
  const cantBeCorrected = (args: Record<string, unknown>): string | undefined =>
    args.id === "11" && args.notes != null ? "notes not set" : undefined;

  it("keeps a clip it can't make again", async () => {
    clip("Chords").notes = "F3 1|1";
    live.refuse = (_, args) => cantBeCorrected(args);
    live.fail = (tool) =>
      tool === "ppal-create-clip" ? "Live said no" : undefined;

    expect(await restore({ folder })).toStrictEqual(
      having({
        ok: false,
        stillDifferent: [
          having({ fields: { notes: "different" }, detail: "notes not set" }),
        ],
        problems: [expect.stringContaining("Live said no")],
      }),
    );
    expect(clip("Chords").id).toBe("11");
  });

  it("keeps the new clip when it can't take the old one's place", async () => {
    clip("Chords").notes = "F3 1|1";
    live.refuse = (_, args) =>
      args.toPath === "[5|1]" ? "not moved: refused" : cantBeCorrected(args);

    await expect(restore({ folder })).rejects.toThrow(
      /"Chords" was left past the end of the song, at bar 17/,
    );
    expect(track("Keys").clips.find((c) => c.from === 64)).toStrictEqual(
      having({ notes: "v100 n/4 E3 1|1" }),
    );
  });

  it("leaves scales alone on a Live whose clips have none", async () => {
    live.version = "12.4.6";
    live.scale = "C Major";
    const scaled = await second();

    live.scale = "D Minor";

    const { report } = await diff({ folder: scaled });

    expect(report.clips).toStrictEqual([]);
  });

  it("stops when a clip can neither go in nor go back", async () => {
    clip("Kick A").warping = false;
    live.fail = (_, args) =>
      args.length == null && args.arrangementLength == null
        ? undefined
        : "Live said no";

    await expect(restore({ folder })).rejects.toThrow(
      /"Kick A" was left past the end of the song/,
    );
    expect(clip("Kick C")).toStrictEqual(having({ id: "22", from: 32 }));
  });

  it("gives a clip that followed the Set's scale that scale again", async () => {
    live.scale = "C Major";
    const scaled = await second();

    clip("Chords").scale = "D Minor";

    expect(await restore({ folder: scaled })).toStrictEqual(OK);
    expect(clip("Chords").scale).toBeUndefined();
  });

  it("doesn't take a new Set scale for a change to the clips", async () => {
    live.scale = "C Major";
    const scaled = await second();

    live.scale = "D Minor";
    clip("Chords").scale = "C Major";

    const { report } = await diff({ folder: scaled });

    expect(report.clips).toStrictEqual([]);
  });

  it("recreates a clip in the scale it had", async () => {
    live.scale = "C Major";
    const scaled = await second();

    live.scale = "D Minor";
    track("Keys").clips = track("Keys").clips.filter((c) => c.id !== "11");

    await restore({ folder: scaled });

    expect(clip("Chords").scale).toBe("C Major");
  });
});

describe("section-snapshot restore --mixer", () => {
  const sends = (): FakeSend[] => [
    { return: "A-Verb", returnId: "r1", gainDb: "-inf" },
    { return: "A-Verb", returnId: "r2", gainDb: -12 },
  ];

  const saved = async (keys: Partial<FakeTrack>): Promise<string> => {
    const out = join(dir, "mixer");

    Object.assign(track("Keys"), keys);
    await save({ start: "5|1", end: "9|1", out });

    return out;
  };

  it("takes a fader and a send at -inf as unchanged", async () => {
    const at = await saved({ gainDb: "-inf", sends: sends() });
    const { report } = await diff({ folder: at });

    expect(report.mixer).toStrictEqual([]);
    expect(await restore({ folder: at, mixer: true })).toStrictEqual(OK);
  });

  it("writes each send to its own return when names repeat", async () => {
    const at = await saved({ sends: sends() });

    track("Keys").sends![1]!.gainDb = -3;

    expect(await restore({ folder: at, mixer: true })).toStrictEqual(OK);
    expect(track("Keys").sends).toStrictEqual(sends());
  });

  it("says when a saved send has no return to go to", async () => {
    const at = await saved({ sends: sends().slice(0, 1) });

    track("Keys").sends![0]!.return = "A-Delay";

    expect(await restore({ folder: at, mixer: true })).toStrictEqual(
      having({
        mixerSkipped: [
          {
            track: "Keys",
            controls: { "send A-Verb": "no return track to match" },
          },
        ],
      }),
    );
  });

  it.each([
    ["now", {}],
    ["at the save", { detail: "arrangement automation unknown while ..." }],
  ])("skips a track playing from Session %s", async (when, atSave) => {
    const at = await saved({ gainDb: -6, sends: sends(), ...atSave });

    Object.assign(track("Keys"), {
      gainDb: -20,
      detail: when === "now" ? "arrangement automation unknown ..." : undefined,
    });
    track("Keys").sends![1]!.gainDb = -3;

    const report = await restore({ folder: at, mixer: true });
    const why = "automation unknown: playing from Session";

    expect(report).toStrictEqual(
      having({
        ok: true,
        mixerSkipped: [
          {
            track: "Keys",
            controls: {
              gainDb: why,
              pan: why,
              "send A-Verb": why,
              "send A-Verb (2)": why,
            },
          },
        ],
      }),
    );
    expect(track("Keys").gainDb).toBe(-20);
    expect(track("Keys").sends![1]!.gainDb).toBe(-3);
  });

  it("skips split stereo pan and says so", async () => {
    const at = await saved({ pan: 0.5 });

    Object.assign(track("Keys"), {
      pan: undefined,
      panningMode: "split",
      leftPan: -1,
      rightPan: 1,
    });

    expect(await restore({ folder: at, mixer: true })).toStrictEqual(
      having({
        mixerSkipped: [
          { track: "Keys", controls: { pan: "split stereo pan" } },
        ],
      }),
    );
    expect(track("Keys").pan).toBeUndefined();
  });

  it("lists an automated control as skipped, not an overridden one", async () => {
    const at = await saved({ gainDb: -6, pan: 0.5 });

    Object.assign(track("Keys"), {
      gainDb: -20,
      pan: -0.5,
      automation: ["gainDb", "pan (overridden)"],
    });

    expect(await restore({ folder: at, mixer: true })).toStrictEqual(
      having({
        mixerSkipped: [{ track: "Keys", controls: { gainDb: "automated" } }],
      }),
    );
    expect(track("Keys")).toStrictEqual(having({ gainDb: -20, pan: 0.5 }));
  });
});

describe("after the Set was reopened or its samples moved", () => {
  it("knows the same sample in another folder", async () => {
    const elsewhere = join(dir, "other");

    mkdirSync(elsewhere);
    renameSync(kick, join(elsewhere, "kick.wav"));

    for (const c of track("Drums").clips) {
      c.sampleFile = join(elsewhere, "kick.wav");
    }

    const { report } = await diff({ folder });

    expect(report.same).toBe(true);
  });

  it("matches tracks by name when the ids are different", async () => {
    track("Keys").id = "901";
    track("Drums").id = "902";
    clip("Chords").notes = "F3 1|1";

    expect(await restore({ folder })).toStrictEqual(OK);
    expect(clip("Chords").notes).toBe("v100 n/4 E3 1|1");
  });

  it("won't guess between tracks that share a name", async () => {
    track("Keys").id = "901";
    live.tracks.push({ id: "3", name: "Keys", type: "midi", clips: [] });

    await expect(restore({ folder })).rejects.toThrow(/match "Keys"/);
  });
});

describe("section-snapshot times and arguments", () => {
  it.each([
    ["5|1", 16],
    ["5|2.5", 17.5],
    ["1|1+n/12", 1 / 3],
    ["2|1-n/8t", 4 - 1 / 3],
  ])("reads the position %s", (text, quarters) => {
    expect(positionInQuarters(text, METER)).toBeCloseTo(quarters);
  });

  it("reads no position from a locator", () => {
    expect(positionInQuarters("loc:Drop", METER)).toBeNull();
  });

  it.each([
    ["2bar", 8],
    ["1bar+n/8", 4.5],
    ["n3/8d", 2.25],
    ["n4.05/4", 4.05],
  ])("reads the length %s", (text, quarters) => {
    expect(lengthInQuarters(text, METER)).toBeCloseTo(quarters);
  });

  it("reads no length from an empty string", () => {
    expect(lengthInQuarters("", METER)).toBeNull();
  });

  it("splits --tracks on commas that aren't escaped", () => {
    const opts = parseArgs(["diff", "snap", "--tracks", String.raw`A, B\, C`]);

    expect(opts).toStrictEqual({
      command: "diff",
      folder: "snap",
      tracks: ["A", "B, C"],
    });
  });

  it.each([
    [["save", "--start", "1|1"], "--end is required"],
    [["restore"], "folder is required"],
    [["diff", "snap", "--mixer"], 'Unknown argument "--mixer"'],
    [["undo"], 'Unknown command "undo"'],
    [["save", "--start", "--end"], "Missing value for --start"],
  ])("refuses %j", (argv, message) => {
    expect(() => parseArgs(argv)).toThrow(message);
  });

  it("names the folder of an unnamed Set", async () => {
    live.name = undefined;

    const { snapshot } = (await save({ start: "5|1", end: "9|1" })) as {
      snapshot: string;
    };

    expect(basename(snapshot)).toMatch(/^Untitled 5_1-9_1 /);
  });

  it("won't write over a snapshot", async () => {
    await expect(
      save({ start: "5|1", end: "9|1", out: folder }),
    ).rejects.toThrow("already holds a snapshot");
  });
});
