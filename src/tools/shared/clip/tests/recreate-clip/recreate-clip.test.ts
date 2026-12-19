// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { beforeEach, describe, expect, it } from "vitest";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import {
  lookupMockObject,
  registerMockObject,
} from "#src/test/mocks/mock-registry.ts";
import { PartialRecreateError, recreateClip } from "../../recreate-clip.ts";

const SOURCE_PATH = livePath.track(0).takeLane(0).arrangementClip(0);
const LANE_PATH = livePath.track(0).takeLane(0);

/** What the copy must receive: per-note state kept, note_id dropped. */
const NOTES = [0, 4, 8, 12].map((start_time, index) => ({
  pitch: 60,
  start_time,
  duration: 1,
  velocity: 100,
  probability: 1,
  velocity_deviation: 0,
  mute: index === 1 ? 1 : 0,
  release_velocity: 64 + index,
}));

/** What the source reads back: the same notes, each with Live's own note_id. */
const RAW_NOTES = NOTES.map((note, index) => ({ ...note, note_id: index + 1 }));

/** The source's live state, mutated when the destination replaces it. */
let sourceProps: Record<string, unknown>;
let sourceNotes: Array<Record<string, number>>;

/**
 * Register a 4-bar take-lane source and a destination lane that replaces it on
 * create — what Live does when the copy covers the clip already on the lane.
 */
function registerSelfOverlappingLane(): void {
  sourceNotes = RAW_NOTES;
  sourceProps = {
    is_midi_clip: 1,
    is_arrangement_clip: 1,
    length: 16,
    start_time: 0,
    start_marker: 0,
    loop_start: 0,
    loop_end: 16,
    end_marker: 16,
    looping: 1,
    signature_numerator: 4,
    signature_denominator: 4,
    name: "Take 1",
    color: 16711680,
    muted: 1,
  };

  registerMockObject("live_set", {
    path: livePath.liveSet,
    properties: { signature_numerator: 4, signature_denominator: 4 },
  });
  registerMockObject("src_clip", {
    path: SOURCE_PATH,
    type: "Clip",
    properties: sourceProps,
    methods: {
      get_notes_extended: () => JSON.stringify({ notes: sourceNotes }),
    },
  });
  registerMockObject("copy_clip", {
    path: livePath.track(0).takeLane(0).arrangementClip(1),
    type: "Clip",
    properties: { is_arrangement_clip: 1, start_time: 0 },
  });
  registerMockObject("lane", {
    path: LANE_PATH,
    type: "TakeLane",
    methods: {
      create_midi_clip: () => {
        // Live truncates or replaces whatever the new clip covers. Here that is
        // the source itself: notes gone, length collapsed.
        sourceNotes = [];
        Object.assign(sourceProps, {
          length: 0,
          loop_end: 0,
          end_marker: 0,
          name: "",
          color: 0,
        });

        return ["id", "copy_clip"];
      },
    },
  });
}

// Copying a take onto its own lane makes Live replace the source the instant the
// new clip is created. Reading the source after that read a wiped clip, so the
// copy landed empty and the original was gone with it.
describe("recreateClip onto the source's own lane", () => {
  beforeEach(registerSelfOverlappingLane);

  /**
   * Run the self-overlapping copy.
   * @param color - Color override, or undefined to keep the source's
   */
  function recreateOverSource(color?: string): void {
    recreateClip(
      LiveAPI.from(SOURCE_PATH),
      LiveAPI.from(LANE_PATH),
      0,
      undefined,
      color,
      [],
      {},
    );
  }

  it("copies the notes the destination wiped, per-note state and all", () => {
    recreateOverSource();

    // mute and release_velocity ride along; only note_id is dropped.
    expect(lookupMockObject("copy_clip")?.call).toHaveBeenCalledWith(
      "add_new_notes",
      { notes: NOTES },
    );
  });

  it.each([
    ["loop_end", 16],
    ["end_marker", 16],
    ["name", "Take 1"],
    // No tool writes `muted`, so a copy that arrives unmuted can only be
    // re-muted by hand in Live.
    ["muted", 1],
  ])("copies the %s the destination wiped", (property, value) => {
    recreateOverSource();

    expect(lookupMockObject("copy_clip")?.set).toHaveBeenCalledWith(
      property,
      value,
    );
  });

  it("copies the color the destination wiped", () => {
    recreateOverSource();

    expect(lookupMockObject("copy_clip")?.set).toHaveBeenCalledWith(
      "color",
      16711680,
    );
  });

  it("creates the clip at the source's original length", () => {
    recreateOverSource();

    expect(lookupMockObject("lane")?.call).toHaveBeenCalledWith(
      "create_midi_clip",
      0,
      16,
    );
  });

  // The source's color is skipped when there is an override, so nothing reads a
  // wiped one back.
  it("applies a color override instead of the source's", () => {
    recreateOverSource("#FF00FF");

    expect(lookupMockObject("copy_clip")?.set).not.toHaveBeenCalledWith(
      "color",
      0,
    );
  });
});

describe("recreateClip on a source with a start offset", () => {
  it("moves the ends before the starts", () => {
    // A 2-bar clip with its first bar trimmed off: the copy is created 4 beats
    // long, so a start of beat 4 sits on its current end. Live drops a start
    // written before the end moves.
    registerMockObject("offset_src", {
      path: SOURCE_PATH,
      type: "Clip",
      properties: {
        is_midi_clip: 1,
        length: 4,
        start_marker: 4,
        loop_start: 4,
        loop_end: 8,
        end_marker: 8,
      },
      methods: { get_notes_extended: () => JSON.stringify({ notes: [] }) },
    });
    const copy = registerMockObject("offset_copy", {
      path: livePath.track(0).takeLane(0).arrangementClip(1),
      type: "Clip",
      properties: { is_arrangement_clip: 1 },
    });

    registerMockObject("offset_lane", {
      path: LANE_PATH,
      type: "TakeLane",
      methods: { create_midi_clip: () => ["id", "offset_copy"] },
    });

    recreateClip(
      LiveAPI.from(SOURCE_PATH),
      LiveAPI.from(LANE_PATH),
      0,
      undefined,
      undefined,
      [],
      {},
    );

    const markers = new Set([
      "start_marker",
      "loop_start",
      "loop_end",
      "end_marker",
    ]);

    expect(
      copy.set.mock.calls.filter(([prop]) => markers.has(prop as string)),
    ).toStrictEqual([
      ["loop_end", 8],
      ["end_marker", 8],
      ["start_marker", 4],
      ["loop_start", 4],
    ]);
  });
});

describe("recreateClip and the source's groove", () => {
  const SOURCE_HAS_GROOVE = { has_groove: 1, groove: ["id", 42] };

  /**
   * Copy a source with or without a groove onto a lane.
   * @param sourceGroove - The source's has_groove/groove state
   * @param copyGroove - What the copy reports after the write
   * @returns What the copy turned out to lose
   */
  function recreateWithGroove(
    sourceGroove: Record<string, unknown>,
    copyGroove: Record<string, unknown> = {},
  ): string[] {
    registerMockObject("groove_src", {
      path: SOURCE_PATH,
      type: "Clip",
      properties: { is_midi_clip: 1, length: 16, ...sourceGroove },
      methods: { get_notes_extended: () => JSON.stringify({ notes: [] }) },
    });
    registerMockObject("groove_copy", {
      path: livePath.track(0).takeLane(0).arrangementClip(1),
      type: "Clip",
      properties: { is_arrangement_clip: 1, ...copyGroove },
    });
    registerMockObject("groove_lane", {
      path: LANE_PATH,
      type: "TakeLane",
      methods: { create_midi_clip: () => ["id", "groove_copy"] },
    });

    const losses: string[] = [];

    recreateClip(
      LiveAPI.from(SOURCE_PATH),
      LiveAPI.from(LANE_PATH),
      0,
      undefined,
      undefined,
      losses,
      {},
    );

    return losses;
  }

  it("copies the source's groove onto the copy", () => {
    const losses = recreateWithGroove(SOURCE_HAS_GROOVE, { has_groove: 1 });

    expect(lookupMockObject("groove_copy")?.set).toHaveBeenCalledWith(
      "groove",
      "id 42",
    );
    expect(losses).toStrictEqual([]);
  });

  // Live answers a set the same way whether or not it landed, so the only
  // honest report is what the copy reads back.
  it("reports the groove as lost when it doesn't land on the copy", () => {
    expect(
      recreateWithGroove(SOURCE_HAS_GROOVE, { has_groove: 0 }),
    ).toStrictEqual(["groove isn't copied"]);
  });

  it("writes no groove, and loses none, when the source has none", () => {
    const losses = recreateWithGroove({ has_groove: 0 });

    expect(lookupMockObject("groove_copy")?.set).not.toHaveBeenCalledWith(
      "groove",
      expect.anything(),
    );
    expect(losses).toStrictEqual([]);
  });
});

describe("recreateClip on an audio source", () => {
  it("copies the source's mute state and groove onto the copy", () => {
    registerMockObject("audio_src", {
      path: SOURCE_PATH,
      type: "Clip",
      properties: {
        is_midi_clip: 0,
        is_audio_clip: 1,
        file_path: "/samples/loop.wav",
        muted: 1,
        has_groove: 1,
        groove: ["id", 42],
      },
    });
    registerMockObject("audio_copy", {
      path: livePath.track(0).takeLane(0).arrangementClip(1),
      type: "Clip",
      properties: { is_arrangement_clip: 1, has_groove: 1 },
    });
    registerMockObject("audio_lane", {
      path: LANE_PATH,
      type: "TakeLane",
      methods: { create_audio_clip: () => ["id", "audio_copy"] },
    });

    recreateClip(
      LiveAPI.from(SOURCE_PATH),
      LiveAPI.from(LANE_PATH),
      0,
      undefined,
      undefined,
      [],
      {},
    );

    expect(lookupMockObject("audio_copy")?.set).toHaveBeenCalledWith(
      "muted",
      1,
    );
    expect(lookupMockObject("audio_copy")?.set).toHaveBeenCalledWith(
      "groove",
      "id 42",
    );
  });
});

// canRecreateClip screens an audio source before any lane is made, so this is
// the narrow window where Live drops the sample in between. Throwing lets the
// caller warn and skip that one copy instead of creating an empty clip.
describe("recreateClip on an audio source with no sample", () => {
  it("throws rather than creating a clip", () => {
    registerMockObject("audio_src", {
      path: livePath.track(0).takeLane(0).arrangementClip(0),
      type: "Clip",
      properties: { is_midi_clip: 0, is_audio_clip: 1, file_path: "" },
    });
    registerMockObject("audio_lane", {
      path: LANE_PATH,
      type: "TakeLane",
      methods: { create_audio_clip: () => ["id", "0"] },
    });

    expect(() =>
      recreateClip(
        LiveAPI.from(SOURCE_PATH),
        LiveAPI.from(LANE_PATH),
        0,
        undefined,
        undefined,
        [],
        {},
      ),
    ).toThrow("audio clip has no sample file");
    expect(lookupMockObject("audio_lane")?.call).not.toHaveBeenCalled();
  });
});

// The create itself either lands a real clip or throws (canRecreateClip and
// createdArrangementClip's own guard rule out anything else), so once it
// returns, a later step failing still leaves that clip behind — a real,
// partial one, not nothing. The caller needs it back to report and count the
// placement instead of treating it like a refusal.
//
// Unit coverage only, on purpose: nothing a caller can send reaches this. A
// deleted sample is refused earlier; a pickup note, an all-digit name and a
// 5000-char name all succeed; and a name long enough to upset Live doesn't
// survive the MCP transport. Don't go hunting for an e2e case.
describe("recreateClip when a later step fails after creating", () => {
  it.each([
    ["MIDI", { is_midi_clip: 1 }, "create_midi_clip"],
    [
      "audio",
      { is_midi_clip: 0, is_audio_clip: 1, file_path: "/samples/loop.wav" },
      "create_audio_clip",
    ],
  ])(
    "throws PartialRecreateError carrying the clip that landed (%s)",
    (_kind, extraProps, createMethod) => {
      registerMockObject("later_src", {
        path: SOURCE_PATH,
        type: "Clip",
        properties: { is_arrangement_clip: 1, length: 4, ...extraProps },
      });
      registerMockObject("later_copy", {
        path: livePath.track(0).takeLane(0).arrangementClip(1),
        type: "Clip",
        properties: { is_arrangement_clip: 1 },
      });
      registerMockObject("later_lane", {
        path: LANE_PATH,
        type: "TakeLane",
        methods: { [createMethod]: () => ["id", "later_copy"] },
      });

      let caught: unknown;

      try {
        recreateClip(
          LiveAPI.from(SOURCE_PATH),
          LiveAPI.from(LANE_PATH),
          0,
          undefined,
          "not-a-color", // setColor throws on a malformed hex
          [],
          {},
        );
      } catch (error) {
        caught = error;
      }

      expect(caught).toBeInstanceOf(PartialRecreateError);
      expect((caught as PartialRecreateError).name).toBe(
        "PartialRecreateError",
      );
      expect((caught as PartialRecreateError).partialClip.id).toBe(
        "later_copy",
      );
    },
  );
});

describe("recreateClip when Live makes no clip", () => {
  const audioSource = {
    is_midi_clip: 0,
    is_audio_clip: 1,
    file_path: "/samples/loop.wav",
  };

  it("names the position and the sample file", () => {
    registerMockObject("none_src", {
      path: SOURCE_PATH,
      type: "Clip",
      properties: audioSource,
    });
    registerMockObject("none_lane", {
      path: LANE_PATH,
      type: "TakeLane",
      methods: { create_audio_clip: () => ["id", "0"] },
    });

    expect(() =>
      recreateClip(
        LiveAPI.from(SOURCE_PATH),
        LiveAPI.from(LANE_PATH),
        16,
        undefined,
        undefined,
        [],
        {},
      ),
    ).toThrow(
      'Live created no clip at t0/l0[5|1] from sampleFile "/samples/loop.wav"',
    );
  });

  it("names the destination by id when it has no path", () => {
    registerMockObject("none_src", {
      path: SOURCE_PATH,
      type: "Clip",
      properties: audioSource,
    });
    registerMockObject("bare_lane", {
      type: "TakeLane",
      methods: { create_audio_clip: () => ["id", "0"] },
    });

    expect(() =>
      recreateClip(
        LiveAPI.from(SOURCE_PATH),
        LiveAPI.from("id bare_lane"),
        16,
        undefined,
        undefined,
        [],
        {},
      ),
    ).toThrow(
      'Live created no clip at id bare_lane from sampleFile "/samples/loop.wav"',
    );
  });
});
