// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// A copy from partway into a clip, to or from a take lane. Live's duplicate
// can't place a clip on a lane, so the range is cut in the holding area and
// the lane clip is re-created from that piece.

import { beforeEach, describe, expect, it, vi } from "vitest";
import "../../../../tests/duplicate-mocks-test-helpers.ts";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import { children } from "#src/test/mocks/mock-live-api.ts";
import {
  registerMockObject,
  type RegisteredMockObject,
} from "#src/test/mocks/mock-registry.ts";
import { registerTakeLaneTrack } from "#src/tools/shared/arrangement/tests/helpers/take-lane-test-helpers.ts";

vi.mock(import("#src/shared/max/v8-max-console.ts"), () => ({
  maxError: vi.fn(),
  maxLog: vi.fn(),
  emitWarning: vi.fn(),
}));

import { duplicate } from "#src/tools/actions/duplicate/duplicate.ts";
import {
  registerArrangementSource,
  registerLiveSet,
  registerTakeLaneSource,
  SOURCE_NOTE,
} from "#src/tools/actions/duplicate/helpers/duplicate-take-lane-test-helpers.ts";
import {
  createShortenedClipInHoldingMock,
  moveClipFromHoldingMock,
  updateClipMock,
} from "../../../../tests/setup.ts";

const PIECE_ID = "holding_clip_id";
const PIECE_DELETE = `id ${PIECE_ID}`;
// An 8-bar clip: copied from bar 3 for 2 bars, offset 8 and length 8.
const EIGHT_BARS = {
  length: 32,
  end_time: 32,
  loop_end: 32,
  end_marker: 32,
  looping: 0,
};
const NEXT_CLIP =
  "arrangementLength landed at 6bar: the next clip starts there";

type Entry = { id: string; path: string; created?: string; detail?: string };

/**
 * The trimmed copy the holding area ends up with: bars 3-4 of an 8-bar clip.
 * @param props - Property overrides
 */
function registerPiece(props: Record<string, unknown> = {}): void {
  registerMockObject(PIECE_ID, {
    path: "live_set tracks 0 arrangement_clips 5",
    type: "Clip",
    properties: {
      is_arrangement_clip: 1,
      is_midi_clip: 1,
      start_time: 108,
      end_time: 116,
      length: 8,
      loop_start: 0,
      loop_end: 16,
      start_marker: 8,
      end_marker: 16,
      looping: 0,
      signature_numerator: 4,
      signature_denominator: 4,
      ...props,
    },
    methods: {
      get_notes_extended: () => JSON.stringify({ notes: [SOURCE_NOTE] }),
    },
  });
}

/**
 * Copy bars 3-4 of the 8-bar clip to a take lane at bar 5.
 * @param extra - More duplicate args
 * @returns The copy's entry
 */
async function copyToLane(extra: Record<string, unknown> = {}): Promise<Entry> {
  return (await duplicate({
    type: "clip",
    id: "src_clip",
    toPath: "t0/l0[5|1]",
    sourceStart: "3|1",
    arrangementLength: "2bar",
    ...extra,
  })) as Entry;
}

beforeEach(() => {
  registerLiveSet();
  registerPiece();
});

describe("sourceStart to a take lane", () => {
  it("re-creates the lane clip from the trimmed piece, then removes the piece", async () => {
    registerArrangementSource(true, undefined, { extraProps: EIGHT_BARS });

    const track = registerTakeLaneTrack({ initialLanes: 0 });
    const copy = await copyToLane();

    expect(copy).toStrictEqual({
      id: expect.any(String),
      path: "t0/l0[5|1]",
      created: "l0",
      detail: "re-created on the take lane",
    });
    // The piece is cut to the range's end (offset 8 + 8 beats), as on the main lane.
    expect(createShortenedClipInHoldingMock).toHaveBeenCalledWith(
      expect.anything(),
      expect.anything(),
      16,
      expect.any(Number),
      true,
      expect.anything(),
    );
    expect(track.call).toHaveBeenCalledWith(
      "create_midi_clip",
      expect.any(Number),
      8,
    );
    expect(track.call).toHaveBeenCalledWith("delete_clip", PIECE_DELETE);
    // Re-created where it lands, not moved there.
    expect(moveClipFromHoldingMock).not.toHaveBeenCalled();
    expect(updateClipMock).not.toHaveBeenCalled();
  });

  it("runs to the clip's end when no length is given", async () => {
    registerArrangementSource(true, undefined, { extraProps: EIGHT_BARS });
    registerTakeLaneTrack({ initialLanes: 0 });

    await duplicate({
      type: "clip",
      id: "src_clip",
      toPath: "t0/l0[5|1]",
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

  it("is a plain re-create when sourceStart is the clip's own start", async () => {
    registerArrangementSource(true, undefined, { extraProps: EIGHT_BARS });
    registerTakeLaneTrack({ initialLanes: 0 });

    await copyToLane({ sourceStart: "1|1", arrangementLength: undefined });

    expect(createShortenedClipInHoldingMock).not.toHaveBeenCalled();
  });

  it("grows a length past the clip's end on the lane, and says what the growth did", async () => {
    registerArrangementSource(true, undefined, {
      extraProps: { ...EIGHT_BARS, looping: 1 },
    });
    registerTakeLaneTrack({ initialLanes: 0 });
    updateClipMock.mockImplementationOnce(({ ids }) =>
      Promise.resolve([{ id: ids, detail: NEXT_CLIP }]),
    );

    // 6 bars of the 8-bar clip are left after bar 3, so 7 bars wrap.
    const copy = await copyToLane({ arrangementLength: "7bar" });

    expect(updateClipMock).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ ids: copy.id, arrangementLength: "7bar" }),
      expect.anything(),
    );
    expect(copy.detail).toBe(`re-created on the take lane; ${NEXT_CLIP}`);
  });

  it("doesn't resize a copy the clip has enough left for", async () => {
    registerArrangementSource(true, undefined, { extraProps: EIGHT_BARS });
    registerTakeLaneTrack({ initialLanes: 0 });

    await copyToLane({ arrangementLength: "1bar" });

    expect(updateClipMock).not.toHaveBeenCalled();
  });

  it("says which notes the range's edges cut", async () => {
    registerArrangementSource(true, undefined, {
      extraProps: EIGHT_BARS,
      getNotesExtended: () =>
        JSON.stringify({
          notes: [
            { pitch: 60, start_time: 6, duration: 4, mute: 0 },
            { pitch: 62, start_time: 14, duration: 4, mute: 0 },
          ],
        }),
    });
    registerTakeLaneTrack({ initialLanes: 0 });

    const copy = await copyToLane();

    expect(copy.detail).toBe(
      "re-created on the take lane; " +
        "1 note crossed the range's start and is left out; " +
        "1 note crossed the range's end and now ends there",
    );
  });

  it("keeps what the re-create loses on the entry, once", async () => {
    registerArrangementSource(true, undefined, {
      extraProps: { ...EIGHT_BARS, has_envelopes: 1 },
    });
    registerTakeLaneTrack({ initialLanes: 0 });

    const copy = await copyToLane();

    expect(copy.detail).toBe(
      "re-created on the take lane (automation envelopes aren't copied)",
    );
  });

  it("removes the piece when the lane clip can't be made", async () => {
    registerArrangementSource(true, undefined, { extraProps: EIGHT_BARS });

    const track = registerTakeLaneTrack({
      initialLanes: 0,
      clipCreationFails: true,
    });
    const copy = await copyToLane();

    expect(copy.detail).toContain(
      "the take-lane copy failed: Live created no clip",
    );
    expect(track.call).toHaveBeenCalledWith("delete_clip", PIECE_DELETE);
  });

  it("removes the piece and reports a lane clip that was only half filled", async () => {
    registerArrangementSource(true, undefined, { extraProps: EIGHT_BARS });

    const track = registerTakeLaneTrack({
      initialLanes: 0,
      postCreateFails: true,
    });
    const copy = await copyToLane();

    expect(copy.detail).toContain(
      "the take-lane copy is incomplete (notes failed)",
    );
    expect(copy.detail).toContain("not resized");
    expect(track.call).toHaveBeenCalledWith("delete_clip", PIECE_DELETE);
  });

  it("removes the holding copy when the front trim fails", async () => {
    registerArrangementSource(true, undefined, { extraProps: EIGHT_BARS });

    const track = registerTakeLaneTrack({ initialLanes: 0 });

    // The front trim's temp clip can't be made.
    track.methods.create_midi_clip = () => ["id", 0];

    await expect(copyToLane()).resolves.toMatchObject({
      detail: expect.stringContaining("the take-lane copy failed"),
    });
    expect(track.call).toHaveBeenCalledWith("delete_clip", PIECE_DELETE);
  });

  it("says a piece that couldn't be removed, on the copy's entry", async () => {
    registerArrangementSource(true, undefined, { extraProps: EIGHT_BARS });

    const track = registerTakeLaneTrack({ initialLanes: 0 });
    const deleteClip = track.methods.delete_clip;

    track.methods.delete_clip = (...args: unknown[]) => {
      if (args[0] === PIECE_DELETE) {
        throw new Error("Live won't delete it");
      }

      return deleteClip?.(...args);
    };

    const copy = await copyToLane();

    expect(copy.path).toBe("t0/l0[5|1]");
    expect(copy.detail).toBe(
      "re-created on the take lane; couldn't remove the temp arrangement clip (Live won't delete it)",
    );
  });

  it("reports a failed copy that left the piece behind as a change", async () => {
    registerArrangementSource(true, undefined, { extraProps: EIGHT_BARS });

    const track = registerTakeLaneTrack({
      initialLanes: 0,
      clipCreationFails: true,
    });

    track.methods.delete_clip = () => {
      throw new Error("Live won't delete it");
    };

    const copy = await copyToLane();

    // Not a skip: the Set changed, so the entry says what is left.
    expect(copy.detail).toContain("couldn't remove the temp arrangement clip");
    expect(copy.detail).not.toContain("skipped");
  });

  it("refuses a position the clip never plays, before making a lane", async () => {
    registerArrangementSource(true, undefined, { extraProps: EIGHT_BARS });

    const track = registerTakeLaneTrack({ initialLanes: 0 });

    await expect(copyToLane({ sourceStart: "9|1" })).rejects.toThrow(
      "sourceStart 9|1 is at or past the clip's end",
    );
    expect(createShortenedClipInHoldingMock).not.toHaveBeenCalled();
    expect(track.call).not.toHaveBeenCalledWith("create_take_lane");
  });
});

describe("sourceStart from a take-lane clip", () => {
  /**
   * Copy bars 3-4 of the take-lane clip.
   * @param toPath - Where the copy goes
   * @param extra - More duplicate args
   * @returns The copy's entry
   */
  async function copyFromLane(
    toPath: string,
    extra: Record<string, unknown> = {},
  ): Promise<Entry> {
    return (await duplicate({
      type: "clip",
      id: "tl_src_clip",
      toPath,
      sourceStart: "3|1",
      arrangementLength: "2bar",
      ...extra,
    })) as Entry;
  }

  it("cuts the range from a stand-in on the main lane, then removes it", async () => {
    const track = registerTakeLaneTrack({ initialLanes: 1 });

    registerTakeLaneSource(EIGHT_BARS);

    const copy = await copyFromLane("t0[5|1]");

    // The stand-in is the whole take-lane clip, past where the copy lands.
    expect(track.call).toHaveBeenCalledWith(
      "create_midi_clip",
      expect.any(Number),
      32,
    );

    const [, standInStart] = (track.call.mock.calls.find(
      ([method]) => method === "create_midi_clip",
    ) ?? []) as unknown[];
    const [cutFrom] = createShortenedClipInHoldingMock.mock
      .calls[0] as unknown as [LiveAPI];

    expect(standInStart).toBeGreaterThan(16);
    expect(cutFrom.id).toMatch(/^tl_clip_/);
    expect(track.call).toHaveBeenCalledWith("delete_clip", `id ${cutFrom.id}`);
    expect(moveClipFromHoldingMock).toHaveBeenCalledWith(
      PIECE_ID,
      expect.anything(),
      16,
      true,
      expect.anything(),
    );
    expect(copy.detail).toBe("promoted to the main lane by re-creating it");
  });

  /**
   * Make the next move from holding land a 16-beat clip that is on the track,
   * as it is when update-clip is asked to grow it.
   * @param track - The track
   */
  function placeOnTrack(track: RegisteredMockObject): void {
    moveClipFromHoldingMock.mockImplementationOnce((_id, _track, start) => {
      registerMockObject("placed_clip", {
        path: livePath.track(0).arrangementClip(9),
        type: "Clip",
        properties: {
          is_arrangement_clip: 1,
          is_midi_clip: 1,
          start_time: start,
          end_time: start + 16,
        },
      });
      track.properties.arrangement_clips = children("placed_clip");

      return LiveAPI.from("placed_clip") as never;
    });
  }

  /**
   * Make deleting the first clip the track makes (the stand-in) fail.
   * @param track - The track
   */
  function failStandInRemoval(track: RegisteredMockObject): void {
    const deleteClip = track.methods.delete_clip;
    const createClip = track.methods.create_midi_clip;
    let standIn: unknown;

    // The first clip made is the stand-in; the front trim's temp clips follow.
    track.methods.create_midi_clip = (...args: unknown[]) => {
      const made = createClip?.(...args) as unknown[];

      standIn ??= `id ${String(made[1])}`;

      return made;
    };

    track.methods.delete_clip = (...args: unknown[]) => {
      if (args[0] === standIn) {
        throw new Error("Live won't delete it");
      }

      return deleteClip?.(...args);
    };
  }

  /**
   * @param track - The track
   * @returns Whether the first delete of a stand-in came before the first grow
   */
  function standInGoneBeforeGrow(track: RegisteredMockObject): boolean {
    const [deleteOrder] = track.call.mock.calls.flatMap(([method, id], n) =>
      method === "delete_clip" && String(id).startsWith("id tl_clip_")
        ? [track.call.mock.invocationCallOrder[n] as number]
        : [],
    );

    return (
      deleteOrder != null &&
      deleteOrder < (updateClipMock.mock.invocationCallOrder[0] as number)
    );
  }

  it("grows a main-lane copy past the clip's end, after the stand-in is gone", async () => {
    const track = registerTakeLaneTrack({ initialLanes: 1 });

    registerTakeLaneSource({ ...EIGHT_BARS, looping: 1 });
    placeOnTrack(track);

    await copyFromLane("t0[5|1]", { arrangementLength: "7bar" });

    expect(updateClipMock).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ arrangementLength: "7bar" }),
      expect.anything(),
    );
    expect(standInGoneBeforeGrow(track)).toBe(true);
  });

  it("says where a grown main-lane copy was stopped", async () => {
    const track = registerTakeLaneTrack({ initialLanes: 1 });

    registerTakeLaneSource({ ...EIGHT_BARS, looping: 1 });
    placeOnTrack(track);
    updateClipMock.mockImplementationOnce(({ ids }) =>
      Promise.resolve([{ id: ids, detail: NEXT_CLIP }]),
    );

    const copy = await copyFromLane("t0[5|1]", { arrangementLength: "7bar" });

    expect(copy.detail).toBe(
      `promoted to the main lane by re-creating it; ${NEXT_CLIP}`,
    );
    expect(standInGoneBeforeGrow(track)).toBe(true);
  });

  it("keeps a main-lane copy whose growth threw, and says why", async () => {
    const track = registerTakeLaneTrack({ initialLanes: 1 });

    registerTakeLaneSource({ ...EIGHT_BARS, looping: 1 });
    placeOnTrack(track);
    updateClipMock.mockRejectedValueOnce(new Error("grow failed"));

    const copy = await copyFromLane("t0[5|1]", { arrangementLength: "7bar" });

    expect(copy.path).toBe("t0[5|1]");
    expect(copy.detail).toContain("grow failed");
    expect(standInGoneBeforeGrow(track)).toBe(true);
  });

  it("reports a main-lane copy Live made no clip for as changed, not skipped", async () => {
    registerTakeLaneTrack({ initialLanes: 1 });
    registerTakeLaneSource({ ...EIGHT_BARS, looping: 1 });

    // The grown copy isn't on the track, so update-clip names no clip there.
    expect(
      await copyFromLane("t0[5|1]", { arrangementLength: "7bar" }),
    ).toStrictEqual({ path: "t0[5|1]", detail: "Live made no copy there" });
  });

  it("keeps what couldn't be removed when no copy was made", async () => {
    const track = registerTakeLaneTrack({ initialLanes: 1 });

    registerTakeLaneSource({ ...EIGHT_BARS, looping: 1 });
    failStandInRemoval(track);

    expect(
      await copyFromLane("t0[5|1]", { arrangementLength: "7bar" }),
    ).toStrictEqual({
      path: "t0[5|1]",
      detail:
        "Live made no copy there; " +
        "couldn't remove the temp arrangement clip (Live won't delete it)",
    });
  });

  it("removes the stand-in when the holding copy can't be made", async () => {
    const track = registerTakeLaneTrack({ initialLanes: 1 });

    registerTakeLaneSource(EIGHT_BARS);
    createShortenedClipInHoldingMock.mockImplementationOnce(() => {
      throw new Error("no holding copy");
    });

    await expect(copyFromLane("t0/l0[5|1]")).rejects.toThrow(
      "the take-lane copy failed: no holding copy",
    );
    expect(
      track.call.mock.calls.some(
        ([method, id]) =>
          method === "delete_clip" && String(id).startsWith("id tl_clip_"),
      ),
    ).toBe(true);
  });

  it("keeps what the stand-in loses on the entry", async () => {
    registerTakeLaneTrack({ initialLanes: 1 });
    registerTakeLaneSource({ ...EIGHT_BARS, has_envelopes: 1 });

    const copy = await copyFromLane("t0[5|1]");

    expect(copy.detail).toBe(
      "promoted to the main lane by re-creating it (automation envelopes aren't copied)",
    );
  });

  it("says a stand-in that couldn't be removed, on the copy's entry", async () => {
    const track = registerTakeLaneTrack({ initialLanes: 1 });

    registerTakeLaneSource(EIGHT_BARS);
    failStandInRemoval(track);

    const copy = await copyFromLane("t0[5|1]");

    expect(copy.detail).toBe(
      "promoted to the main lane by re-creating it; " +
        "couldn't remove the temp arrangement clip (Live won't delete it)",
    );
  });

  it("reports a stand-in that couldn't be made as a failed copy", async () => {
    registerTakeLaneTrack({ initialLanes: 1, clipCreationFails: true });
    registerTakeLaneSource(EIGHT_BARS);

    await expect(copyFromLane("t0[5|1]")).rejects.toThrow(
      "the promoted copy failed: couldn't read the range off the take-lane clip",
    );
    expect(createShortenedClipInHoldingMock).not.toHaveBeenCalled();
  });

  it("copies the range onto another take lane", async () => {
    const track = registerTakeLaneTrack({ initialLanes: 2 });

    registerTakeLaneSource(EIGHT_BARS);

    const copy = await copyFromLane("t0/l1[5|1]");

    expect(copy).toStrictEqual({
      id: expect.any(String),
      path: "t0/l1[5|1]",
      detail: "re-created on the take lane",
    });

    // The stand-in and the piece are both gone.
    const deleted = track.call.mock.calls
      .filter(([method]) => method === "delete_clip")
      .map(([, id]) => id);

    expect(deleted).toContain(PIECE_DELETE);
    expect(deleted.some((id) => String(id).startsWith("id tl_clip_"))).toBe(
      true,
    );
  });

  it("copies the range onto the clip's own lane, over the clip", async () => {
    registerTakeLaneTrack({ initialLanes: 1 });
    registerTakeLaneSource(EIGHT_BARS);

    const copy = await copyFromLane("t0/l0[1|1]");

    expect(copy.path).toBe("t0/l0[1|1]");
  });
});
