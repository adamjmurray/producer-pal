// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import "../../../../tests/duplicate-mocks-test-helpers.ts";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import { duplicate } from "#src/tools/actions/duplicate/duplicate.ts";
import {
  children,
  type RegisteredMockObject,
  registerMockObject,
} from "#src/tools/actions/duplicate/helpers/duplicate-test-helpers.ts";
import {
  createShortenedClipInHoldingMock,
  moveClipFromHoldingMock,
  updateClipMock,
} from "../../../../tests/setup.ts";

const COPY_ID = livePath.track(0).arrangementClip(0);
const TEMP_PATH = livePath.track(0).arrangementClip(9);

describe("duplicate - sourceStart", () => {
  it("copies from partway in: holding copy trimmed back and front, then moved", async () => {
    registerSource();

    const track = registerTrack();
    const result = await duplicate({
      type: "clip",
      id: "clip1",
      toPath: "[5|1]",
      sourceStart: "3|1",
      arrangementLength: "2bar",
    });

    expect(result).toStrictEqual({ id: COPY_ID, path: "t0[5|1]" });
    // Kept to the range's end (offset 8 + 8 beats), past where the copy lands.
    expect(createShortenedClipInHoldingMock).toHaveBeenCalledWith(
      expect.anything(),
      expect.anything(),
      16,
      124,
      true,
      expect.anything(),
    );
    // The front trim: a temp clip over the 8 beats before the range.
    expect(track.call).toHaveBeenCalledWith("create_midi_clip", 124, 8);
    expect(moveClipFromHoldingMock).toHaveBeenCalledWith(
      "holding_clip_id",
      expect.anything(),
      16,
      true,
      expect.anything(),
    );
    expect(updateClipMock).not.toHaveBeenCalled();
  });

  it("runs to the clip's end when no length is given", async () => {
    registerSource();
    registerTrack();

    await duplicate({
      type: "clip",
      id: "clip1",
      toPath: "[5|1]",
      sourceStart: "7|1",
    });

    expect(createShortenedClipInHoldingMock).toHaveBeenCalledWith(
      expect.anything(),
      expect.anything(),
      32,
      expect.any(Number),
      true,
      expect.anything(),
    );
  });

  it("is a plain copy when sourceStart is the clip's own start", async () => {
    registerSource();
    registerTrack();

    await duplicate({
      type: "clip",
      id: "clip1",
      toPath: "[5|1]",
      sourceStart: "1|1",
    });

    expect(createShortenedClipInHoldingMock).not.toHaveBeenCalled();
  });

  it("grows a looping copy past the loop's end, so it wraps", async () => {
    registerSource({ looping: 1, length: 16, loop_end: 16 });
    registerTrack();

    const result = await duplicate({
      type: "clip",
      id: "clip1",
      toPath: "[5|1]",
      sourceStart: "3|1",
      arrangementLength: "4bar",
    });

    // The 2 bars left of the loop are placed, then lengthened to the 4 asked.
    expect(createShortenedClipInHoldingMock).toHaveBeenCalledWith(
      expect.anything(),
      expect.anything(),
      16,
      expect.any(Number),
      true,
      expect.anything(),
    );
    expect(updateClipMock).toHaveBeenCalledWith(
      expect.objectContaining({ ids: COPY_ID, arrangementLength: "4bar" }),
      expect.anything(),
    );
    expect(result).toStrictEqual({ id: COPY_ID, path: "t0[5|1]" });
  });

  it("says which notes the range's edges cut", async () => {
    const source = registerSource();

    source.call.mockImplementation((method: string) =>
      method === "get_notes_extended"
        ? JSON.stringify({
            notes: [
              // Crosses the start (beat 8), the end (beat 16), neither.
              { pitch: 60, start_time: 6, duration: 4, mute: 0 },
              { pitch: 61, start_time: 4, duration: 6, mute: 0 },
              { pitch: 62, start_time: 14, duration: 4, mute: 0 },
              { pitch: 63, start_time: 9, duration: 1, mute: 0 },
            ],
          })
        : null,
    );
    registerTrack();

    const result = await duplicate({
      type: "clip",
      id: "clip1",
      toPath: "[5|1]",
      sourceStart: "3|1",
      arrangementLength: "2bar",
    });

    expect(result).toStrictEqual({
      id: COPY_ID,
      path: "t0[5|1]",
      detail:
        "2 notes crossed the range's start and are left out; " +
        "1 note crossed the range's end and now ends there",
    });
  });

  it("counts one note at the start and several at the end", async () => {
    const source = registerSource();

    source.call.mockImplementation((method: string) =>
      method === "get_notes_extended"
        ? JSON.stringify({
            notes: [
              { pitch: 60, start_time: 6, duration: 4, mute: 0 },
              { pitch: 61, start_time: 12, duration: 6, mute: 0 },
              { pitch: 62, start_time: 14, duration: 4, mute: 0 },
            ],
          })
        : null,
    );
    registerTrack();

    const result = await duplicate({
      type: "clip",
      id: "clip1",
      toPath: "[5|1]",
      sourceStart: "3|1",
      arrangementLength: "2bar",
    });

    expect(result).toStrictEqual({
      id: COPY_ID,
      path: "t0[5|1]",
      detail:
        "1 note crossed the range's start and is left out; " +
        "2 notes crossed the range's end and now end there",
    });
  });

  it("removes the holding copy when the front trim fails", async () => {
    registerSource();

    const track = registerTrack({}, { create_midi_clip: () => ["id", 0] });

    await expect(
      duplicate({
        type: "clip",
        id: "clip1",
        toPath: "[5|1]",
        sourceStart: "3|1",
      }),
    ).rejects.toThrow("Live created no clip");
    expect(track.call).toHaveBeenCalledWith(
      "delete_clip",
      "id holding_clip_id",
    );
  });

  it("removes the holding copy when the move fails", async () => {
    registerSource();

    // Nothing is on the track, so no clip was placed.
    const track = registerTrack({ arrangement_clips: children() });

    moveClipFromHoldingMock.mockImplementationOnce(() => {
      throw new Error("Live won't place it");
    });

    await expect(
      duplicate({
        type: "clip",
        id: "clip1",
        toPath: "[5|1]",
        sourceStart: "3|1",
      }),
    ).rejects.toThrow("Live won't place it");
    expect(track.call).toHaveBeenCalledWith(
      "delete_clip",
      "id holding_clip_id",
    );
  });

  it("keeps a clip the failed move did place, and says so", async () => {
    registerSource();
    registerTrack({ arrangement_clips: children() });
    moveClipFromHoldingMock.mockImplementationOnce(() => {
      // The copy is now on the track, at the start and length asked for.
      registerTrack();

      throw new Error("Live won't delete the holding copy");
    });

    expect(
      await duplicate({
        type: "clip",
        id: "clip1",
        toPath: "[5|1]",
        sourceStart: "3|1",
        arrangementLength: "2bar",
      }),
    ).toStrictEqual({
      id: COPY_ID,
      path: "t0[5|1]",
      detail:
        "Live reported an error placing it (Live won't delete the holding copy)",
    });
  });

  it("gives each copy its own sourceStart", async () => {
    registerSource();
    registerTrack();

    await duplicate({
      type: "clip",
      id: "clip1",
      toPath: "[5|1],[9|1]",
      sourceStart: "3|1,5|1",
      arrangementLength: "1bar",
    });

    expect(
      createShortenedClipInHoldingMock.mock.calls.map(
        (call) => (call as unknown[])[2],
      ),
    ).toStrictEqual([12, 20]);
  });

  it("refuses a sourceStart list that doesn't match the copies", async () => {
    registerSource();
    registerTrack();

    await expect(
      duplicate({
        type: "clip",
        id: "clip1",
        toPath: "[5|1],[9|1]",
        sourceStart: "3|1,5|1,7|1",
      }),
    ).rejects.toThrow("this call names 2 copies but sourceStart names 3");
  });

  it("refuses a sourceStart that isn't a position before any copy", async () => {
    registerSource();
    registerTrack();

    await expect(
      duplicate({
        type: "clip",
        id: "clip1",
        toPath: "[5|1],[9|1]",
        sourceStart: "3|1,2bar",
      }),
    ).rejects.toThrow('sourceStart: Invalid bar|beat format: "2bar"');
    expect(createShortenedClipInHoldingMock).not.toHaveBeenCalled();
  });

  it("puts a position the clip never plays on that copy's entry", async () => {
    registerSource();
    registerTrack();

    // A lone refusal fails the call; among several it is that copy's entry.
    await expect(
      duplicate({
        type: "clip",
        id: "clip1",
        toPath: "[5|1]",
        sourceStart: "9|1",
      }),
    ).rejects.toThrow("sourceStart 9|1 is at or past the clip's end");

    const entries = await duplicate({
      type: "clip",
      id: "clip1",
      toPath: "[5|1],[9|1]",
      sourceStart: "3|1,9|1",
    });

    expect(entries).toStrictEqual([
      { id: COPY_ID, path: "t0[5|1]" },
      expect.objectContaining({
        ok: false,
        detail: expect.stringContaining("is at or past the clip's end"),
      }),
    ]);
  });

  it("refuses sourceStart for anything but a clip", async () => {
    registerMockObject("scene1", { path: livePath.scene(0) });

    await expect(
      duplicate({ type: "scene", id: "scene1", sourceStart: "3|1" }),
    ).rejects.toThrow("sourceStart");
  });
});

/**
 * An unlooped 8-bar MIDI session clip, as "clip1".
 * @param properties - Overrides
 * @returns The registered clip
 */
function registerSource(
  properties: Record<string, unknown> = {},
): RegisteredMockObject {
  return registerMockObject("clip1", {
    path: livePath.track(0).clipSlot(0).clip(),
    properties: {
      is_midi_clip: 1,
      is_arrangement_clip: 0,
      looping: 0,
      length: 32,
      start_marker: 0,
      loop_start: 0,
      loop_end: 32,
      signature_numerator: 4,
      signature_denominator: 4,
      ...properties,
    },
  });
}

/**
 * Track 0, taking the temp clip a front trim makes, with the copy on it.
 * @param properties - Track properties
 * @param methods - Overrides for the track's methods
 * @returns The registered track
 */
function registerTrack(
  properties: Record<string, unknown> = {},
  methods: Record<string, () => unknown> = {},
): RegisteredMockObject {
  registerMockObject("live_set", { path: livePath.liveSet });
  registerMockObject("temp", { path: TEMP_PATH, type: "Clip" });
  registerMockObject(COPY_ID, {
    path: COPY_ID,
    properties: { is_arrangement_clip: 1, start_time: 16, end_time: 24 },
  });

  return registerMockObject("live_set/tracks/0", {
    path: livePath.track(0),
    properties: {
      has_midi_input: 1,
      arrangement_clips: children(COPY_ID),
      ...properties,
    },
    methods: {
      create_midi_clip: () => ["id", "temp"],
      ...methods,
    },
  });
}
