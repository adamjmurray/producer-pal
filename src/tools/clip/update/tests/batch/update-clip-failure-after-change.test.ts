// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

// Live can throw partway through a clip's update. What already landed stays, so
// the clip keeps its normal entry — naming what exists now — with a detail for
// what landed and what didn't, no `ok`, and the targets after it still run.

import { beforeEach, describe, expect, it, vi } from "vitest";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import {
  overrideCall,
  USE_CALL_FALLBACK,
} from "#src/test/helpers/mock-registry-test-helpers.ts";
import { children } from "#src/test/mocks/mock-live-api.ts";
import {
  deleteMockObject,
  registerMockObject,
} from "#src/test/mocks/mock-registry.ts";
import {
  setupMidiClipMock,
  setupUpdateClipMocks,
  type UpdateClipMocks,
} from "#src/tools/clip/update/helpers/update-clip-test-helpers.ts";
import { setUpArrangementPair } from "../move-order/arrangement-pair-test-helpers.ts";
import { updateClip } from "#src/tools/clip/update/update-clip.ts";
import {
  registerNeighbourClip,
  setupResizableClip,
} from "#src/tools/clip/update/helpers/arrangement/resizable-clip-test-helpers.ts";
import { newClipReasons } from "#src/tools/clip/update/helpers/entries/clip-reasons.ts";
import { type ProcessSingleClipUpdateParams } from "#src/tools/clip/update/helpers/batch/process-single-clip-update.ts";
import { writeClipProperties } from "#src/tools/clip/update/helpers/batch/write-clip-properties.ts";
import { registerMoveToEmptySlot } from "../session/slot-move-fixtures.ts";

vi.mock(
  import("#src/live-api-adapter/protocols/code-exec-v8-protocol.ts"),
  () => ({
    executeNoteCode: vi.fn(),
    executeNoteCodeWithData: vi.fn(),
    requestCodeExecution: vi.fn(),
    handleCodeExecResult: vi.fn(),
  }),
);

import { executeNoteCode } from "#src/live-api-adapter/protocols/code-exec-v8-protocol.ts";
import {
  failOnSet,
  LIVE_FAILURE,
} from "#src/tools/shared/tests/write-conformance/write-conformance-fixtures.ts";
import {
  codeExecSuccess,
  codeNote,
  toLiveApiNote,
} from "#src/tools/clip/code-exec/tests/code-exec-test-helpers.ts";

describe("updateClip - Live throws after something of a clip landed", () => {
  let mocks: UpdateClipMocks;

  beforeEach(() => {
    mocks = setupUpdateClipMocks();
    vi.mocked(executeNoteCode).mockReset();
  });

  describe("after note params", () => {
    beforeEach(() => {
      setupMidiClipMock(mocks.clip123);
      mocks.clip123.call("add_new_notes", {
        notes: [
          {
            ...toLiveApiNote(codeNote(60, 0, { velocity: 100 })),
            mute: 0,
            release_velocity: 64,
          },
        ],
      });
      // Code runs last
      vi.mocked(executeNoteCode).mockRejectedValue(new Error(LIVE_FAILURE));
    });

    it.each([
      { transforms: "velocity = 100" },
      { transforms: "D3: velocity = 10" },
      { notes: "C3 1|1" },
      { quantizePitch: "D3" },
      { quantize: 0 },
    ])("skips the clip when %o changed nothing", async (args) => {
      await expect(
        updateClip({ id: "123", ...args, code: "return notes" }),
      ).rejects.toThrow(new Error(LIVE_FAILURE));
    });

    it.each([
      [{ transforms: "velocity = 10" }, "notes"],
      [{ notes: "D3 1|1" }, "notes"],
      [{ quantize: 1 }, "quantize"],
    ])("keeps the entry when %o changed the clip", async (args, landed) => {
      expect(
        await updateClip({ id: "123", ...args, code: "return notes" }),
      ).toStrictEqual({
        id: "123",
        path: "t0/s0",
        detail: `${LIVE_FAILURE}; already changed: ${landed}`,
      });
    });
  });

  it("keeps the entry when code's notes landed only in part", async () => {
    setupMidiClipMock(mocks.clip123);
    mocks.clip123.call("add_new_notes", {
      notes: [codeNote(60, 0), codeNote(62, 1)].map(toLiveApiNote),
    });
    vi.mocked(executeNoteCode).mockResolvedValue(
      codeExecSuccess([codeNote(60, 0), codeNote(64, 2)]),
    );
    // The D3 is gone by the time adding the E3 fails
    overrideCall(mocks.clip123, (method) => {
      if (method === "add_new_notes") {
        throw new Error(LIVE_FAILURE);
      }

      return USE_CALL_FALLBACK;
    });

    const result = await updateClip({ id: "123", code: "x" });

    expect(result).toStrictEqual({
      id: "123",
      path: "t0/s0",
      detail: `${LIVE_FAILURE}; already changed: notes`,
    });
  });

  describe("properties", () => {
    it("keeps the name that was set when the color is refused, and still runs the next clip", async () => {
      setupMidiClipMock(mocks.clip123);
      setupMidiClipMock(mocks.clip456);
      failOnSet(mocks.clip123, "color");

      const result = await updateClip({
        id: "123,456",
        name: "A,B",
        color: "#FF0000",
      });

      expect(result).toStrictEqual([
        {
          id: "123",
          path: "t0/s0",
          detail: `${LIVE_FAILURE}; already changed: name`,
        },
        expect.objectContaining({ id: "456", path: "t1/s1" }),
      ]);
      expect(mocks.clip456.set).toHaveBeenCalledWith("name", "B");
      expect(result).not.toContainEqual(expect.objectContaining({ ok: false }));
    });

    it("names every property that landed, once each, in the order they did", async () => {
      setupMidiClipMock(mocks.clip123, { length: 4 });
      failOnSet(mocks.clip123, "end_marker");

      const result = await updateClip({
        id: "123",
        name: "A",
        looping: false,
        length: "2bar",
      });

      expect(result).toStrictEqual({
        id: "123",
        path: "t0/s0",
        detail: expect.stringMatching(
          new RegExp(`^${LIVE_FAILURE}; already changed: name, .*region`),
        ),
      });
    });

    it.each([
      ["loop_end", 1, { start: "2|1", length: "1bar" }, "loop_start"],
      ["loop_start", 1, { start: "2|1", length: "1bar" }, "start_marker"],
      [
        "start_marker",
        1,
        { looping: false, start: "2|1", length: "1bar" },
        "looping",
      ],
      ["end_marker", 0, { length: "1bar" }, "start_marker"],
    ])(
      "calls a landed %s part of the region",
      async (_landed, looping, region, refused) => {
        setupMidiClipMock(mocks.clip123, {
          looping,
          loop_start: 0,
          loop_end: 8,
          start_marker: 0,
          end_marker: 8,
          length: 8,
        });
        failOnSet(mocks.clip123, refused);

        const result = await updateClip({ id: "123", ...region });

        expect(result).toStrictEqual({
          id: "123",
          path: "t0/s0",
          detail: `${LIVE_FAILURE}; already changed: region`,
        });
      },
    );

    it("names a landed meter as the time signature, once", async () => {
      setupMidiClipMock(mocks.clip123, { length: 4 });
      failOnSet(mocks.clip123, "end_marker");

      const result = await updateClip({
        id: "123",
        timeSignature: "3/4",
        length: "1bar",
      });

      expect(mocks.clip123.set).toHaveBeenCalledWith("signature_numerator", 3);
      expect(result).toStrictEqual({
        id: "123",
        path: "t0/s0",
        detail: `${LIVE_FAILURE}; already changed: time signature, region`,
      });
    });

    it("keeps the notes that were written when the quantize is refused", async () => {
      setupMidiClipMock(mocks.clip123, { length: 4 });
      mocks.clip123.call.mockImplementation((method: string) => {
        if (method === "quantize") {
          throw new Error(LIVE_FAILURE);
        }

        return JSON.stringify({ notes: [] });
      });

      const result = await updateClip({
        id: "123",
        notes: "C3 1|1",
        quantize: 1,
      });

      expect(result).toStrictEqual({
        id: "123",
        path: "t0/s0",
        detail: `${LIVE_FAILURE}; already changed: notes`,
      });
    });
  });

  describe("a move into a clip slot", () => {
    /**
     * The slots a move from t0/s0 to t1/s2 needs, and a track that takes it.
     */
    function registerMoveSlots(): void {
      registerMockObject("track-1", {
        path: livePath.track(1),
        properties: { has_midi_input: 1, is_frozen: 0 },
      });

      for (const [track, scene, hasClip] of [
        [0, 0, 1],
        [1, 2, 0],
      ] as const) {
        registerMockObject(`t${track}/s${scene}`, {
          path: livePath.track(track).clipSlot(scene),
          properties: { has_clip: hasClip },
        });

        if (!hasClip) {
          registerMockObject(`t${track}/s${scene}/clip`, {
            path: livePath.track(track).clipSlot(scene).clip(),
          });
        }
      }
    }

    it("reports the clip the copy made when the step after the move throws", async () => {
      setupMidiClipMock(mocks.clip123);
      registerMoveSlots();
      vi.mocked(executeNoteCode).mockRejectedValue(new Error(LIVE_FAILURE));

      const result = await updateClip({
        id: "123",
        toPath: "t1/s2",
        code: "x",
      });

      // The copy exists and the source is gone: the entry names the copy.
      expect(result).toStrictEqual({
        id: "t1/s2/clip",
        path: "t1/s2",
        detail: `${LIVE_FAILURE}; already changed: copy at t1/s2`,
      });
    });

    it("still runs the next clip", async () => {
      setupMidiClipMock(mocks.clip123);
      setupMidiClipMock(mocks.clip456);
      registerMoveSlots();
      vi.mocked(executeNoteCode)
        .mockRejectedValueOnce(new Error(LIVE_FAILURE))
        .mockResolvedValue(codeExecSuccess([]));

      const result = await updateClip({
        id: "123,456",
        toPath: "t1/s2,t1/s1",
        code: "x",
      });

      expect(result).toStrictEqual([
        expect.objectContaining({
          path: "t1/s2",
          detail: `${LIVE_FAILURE}; already changed: copy at t1/s2`,
        }),
        expect.objectContaining({ id: "456" }),
      ]);
    });
  });
});

describe("updateClip - a clip cleared before its turn", () => {
  it("is skipped with the reason, whatever cleared it", async () => {
    const mocks = setupUpdateClipMocks();

    setupMidiClipMock(mocks.clip123);
    setupMidiClipMock(mocks.clip456);
    // The first clip's write is what takes the second one out of the Set.
    mocks.clip123.set.mockImplementation(() => {
      deleteMockObject("456");
    });

    const result = await updateClip({ id: "123,456", name: "A,B" });

    expect(result).toStrictEqual([
      expect.objectContaining({ id: "123" }),
      {
        id: "456",
        ok: false,
        detail: "not updated: the clip was overwritten earlier in this call",
      },
    ]);
  });
});

describe("updateClip - a clip named twice", () => {
  // The later mention re-creates the clip in another slot, so the earlier
  // mention's id and slot name nothing once that lands: it says only what the
  // caller wrote, and was never written.
  it("leaves the earlier mention without the id and slot the later move retires", async () => {
    const mocks = setupUpdateClipMocks();

    setupMidiClipMock(mocks.clip123);
    registerMoveToEmptySlot();

    const result = await updateClip({
      id: "123",
      path: "t0/s0",
      toPath: "t1/s9,t1/s2",
    });

    expect(result).toStrictEqual([
      { id: "123", detail: 'named again as "t0/s0" later in this call' },
      { id: "t1/s2/clip", path: "t1/s2" },
    ]);
  });
});

describe("updateClip - Live throws after an arrangement write landed", () => {
  it("reports the copy a move made when deleting the source throws", async () => {
    const track = setUpArrangementPair();

    overrideCall(track, function (method, id) {
      if (method === "delete_clip" && id === "id 100") {
        throw new Error(LIVE_FAILURE);
      }

      return USE_CALL_FALLBACK;
    });

    const result = await updateClip({
      id: "100,101",
      arrangementStart: "17|1,25|1",
    });

    // Not the source's id: it is still there, but the clip that moved is the copy.
    expect(result).toStrictEqual([
      {
        id: "copy-1",
        path: expect.any(String),
        detail: expect.stringMatching(
          new RegExp(`^${LIVE_FAILURE}; already changed: copy at `),
        ),
      },
      expect.objectContaining({ id: "copy-2" }),
    ]);
    expect(result).not.toContainEqual(expect.objectContaining({ ok: false }));
  });

  it("reports the shortened clip when the move after it throws", async () => {
    const track = setUpArrangementPair();

    overrideCall(track, function (method) {
      if (method === "duplicate_clip_to_arrangement") {
        throw new Error(LIVE_FAILURE);
      }

      return USE_CALL_FALLBACK;
    });

    const result = await updateClip({
      id: "100,101",
      arrangementStart: "17|1,25|1",
      arrangementLength: "2bar",
    });

    // Each clip was cut to 2 bars where it sits; neither move landed.
    expect(result).toStrictEqual([
      {
        id: "100",
        path: expect.any(String),
        detail: `${LIVE_FAILURE}; already changed: shortened`,
      },
      {
        id: "101",
        path: expect.any(String),
        detail: `${LIVE_FAILURE}; already changed: shortened`,
      },
    ]);
  });

  // The clear ahead of the clip landed, and the clip was unlooped for the
  // resize, when Live refused its new span: it is looped again.
  it("keeps the clip's entry when Live refuses a lengthening partway", async () => {
    const { sourceClip, track } = setupResizableClip();
    const resize = sourceClip.set.getMockImplementation() as (
      property: string,
      value: unknown,
    ) => void;

    registerNeighbourClip(track);
    overrideCall(track, function (method) {
      if (method === "create_midi_clip") {
        track.properties.arrangement_clips = children("789");
      }

      return USE_CALL_FALLBACK;
    });
    // Unlooped for the resize, then Live refuses the new span.
    sourceClip.set.mockImplementation((property: string, value: unknown) => {
      if (property === "loop_end" && sourceClip.properties.looping === 0) {
        throw new Error(LIVE_FAILURE);
      }

      resize(property, value);
    });

    const result = await updateClip({
      id: "789",
      arrangementLength: "3bar",
      name: "X",
    });

    expect(result).toStrictEqual({
      id: "789",
      path: "t0[1|1]",
      detail: `${LIVE_FAILURE}; already changed: name, overwrote the clip at t0[2|1]`,
    });
    // Looped again, its loop brace kept.
    expect(sourceClip.properties).toStrictEqual(
      expect.objectContaining({ looping: 1, loop_start: 0, loop_end: 4 }),
    );
  });
});

describe("writeClipProperties - what it says landed", () => {
  it("names each meter property it writes as the time signature", () => {
    setupMidiClipMock(
      registerMockObject("123", {
        path: livePath.track(0).clipSlot(0).clip(),
        type: "Clip",
      }),
      { length: 4 },
    );

    const journal = vi.fn();

    writeClipProperties(
      {
        clip: LiveAPI.from("123"),
        name: "A",
        timeSignature: "3/4",
        reasons: { ...newClipReasons(), journal },
      } as unknown as ProcessSingleClipUpdateParams,
      {
        timeSigNumerator: 3,
        timeSigDenominator: 4,
        isLooping: true,
        wasLooping: true,
      },
    );

    expect(journal.mock.calls.map(([phrase]) => phrase)).toStrictEqual([
      "name",
      "time signature",
      "time signature",
    ]);
  });
});
