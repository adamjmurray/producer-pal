// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

// A frozen track plays its freeze audio: only an edit to what Live rendered
// into it goes unheard, so only such an edit says so.

import { beforeEach, describe, expect, it, vi } from "vitest";
import { executeNoteCode } from "#src/live-api-adapter/protocols/code-exec-v8-protocol.ts";
import { requestNode } from "#src/live-api-adapter/protocols/node-request-v8-protocol.ts";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import { mockClipNotes } from "#src/test/mocks/mock-clip-notes.ts";
import { children } from "#src/test/mocks/mock-live-api.ts";
import {
  mockNonExistentObjects,
  registerMockObject,
} from "#src/test/mocks/mock-registry.ts";
import {
  codeExecFailure,
  codeExecSuccess,
  codeNote,
} from "#src/tools/clip/code-exec/tests/code-exec-test-helpers.ts";
import { answerEnvelopeRoutes } from "#src/tools/clip/envelopes/tests/envelope-route-test-helpers.ts";
import {
  setupAudioClipMock,
  setupMidiClipMock,
  setupUpdateClipMocks,
  type UpdateClipMocks,
} from "#src/tools/clip/update/helpers/update-clip-test-helpers.ts";
import { updateClip } from "#src/tools/clip/update/update-clip.ts";

vi.mock(
  import("#src/live-api-adapter/protocols/node-request-v8-protocol.ts"),
  () => ({ requestNode: vi.fn(), handleNodeResponse: vi.fn() }),
);

vi.mock(
  import("#src/live-api-adapter/protocols/code-exec-v8-protocol.ts"),
  () => ({
    executeNoteCode: vi.fn(),
    executeNoteCodeWithData: vi.fn(),
    requestCodeExecution: vi.fn(),
    handleCodeExecResult: vi.fn(),
  }),
);

const NOTE = "track t0 is frozen: not heard until the user unfreezes it";

const C3 = {
  pitch: 60,
  start_time: 0,
  duration: 1,
  velocity: 100,
  mute: 0,
  probability: 1,
  velocity_deviation: 0,
  release_velocity: 64,
};

/** A param of the device at t0/d0. */
const DEVICE_PARAM = "472";

/** Volume of the first chain in the rack at t0/d1. */
const CHAIN_VOLUME = "473";

let mocks: UpdateClipMocks;

const detailOf = async (args: object): Promise<string> => {
  const entry = await updateClip({ id: "123", ...args });

  return (entry as { detail?: string }).detail ?? "";
};

/**
 * Make the clip hold these notes.
 * @param notes - The notes
 * @param failing - A Live call that throws
 */
function holdNotes(notes: object[], failing?: string): void {
  const { methods } = mockClipNotes(notes);

  mocks.clip123.call.mockImplementation((method, ...args) => {
    if (method === failing) {
      throw new Error(`${method} failed`);
    }

    return methods[method]?.(...args);
  });
}

beforeEach(() => {
  mocks = setupUpdateClipMocks();
  setupMidiClipMock(mocks.clip123);
  holdNotes([C3]);
  registerMockObject("track", {
    path: livePath.track(0),
    type: "Track",
    properties: { is_frozen: 1, has_midi_input: 1, devices: children("dev") },
  });
  registerMockObject(DEVICE_PARAM, {
    type: "DeviceParameter",
    path: livePath.track(0).device(0).parameter(1),
  });
  registerMockObject(CHAIN_VOLUME, {
    type: "DeviceParameter",
    path: `${livePath.track(0).device(1).chain(0)} mixer_device volume`,
  });
  mockNonExistentObjects();
  answerEnvelopeRoutes({ cleared: true });
});

describe("update-clip on a frozen track", () => {
  it.each([
    { notes: "D3 1|1" },
    { transforms: "velocity = 10" },
    { preTransforms: "v0" },
    { quantize: 1 },
    { quantizeGrid: "1/8" },
    { quantizePitch: "C3" },
    { transforms: "D3: velocity = 10", quantize: 1 },
    { duplicateLoop: true },
    { name: "A", notes: "D3 1|1" },
  ])("says a MIDI clip's %o isn't heard", async (args) => {
    expect(await detailOf(args)).toContain(NOTE);
  });

  it.each([
    { gainDb: -6 },
    { pitchShift: 2 },
    { warpMode: "beats" },
    { warping: false },
    { transforms: "gain = -6" },
    { warpOp: "remove", warpBeatTime: 1 },
  ])("says an audio clip's %o isn't heard", async (args) => {
    setupAudioClipMock(mocks.clip123, { file_path: "a.wav" });

    expect(await detailOf(args)).toContain(NOTE);
  });

  it.each([
    { name: "A" },
    { color: "#FF0000" },
    { timeSignature: "3/4" },
    { name: "A", scale: "C Major" },
    { start: "2|1" },
    { length: "1bar" },
    { looping: true },
    { looping: true, firstStart: "1|2" },
    { name: "A", duplicateLoop: false },
    // Ignored on a MIDI clip, so nothing changed.
    { name: "A", gainDb: -6 },
    // Nothing matches, or the note is already like that.
    { transforms: "D3: velocity = 10" },
    { preTransforms: "D3: v0" },
    { transforms: "velocity = 100" },
    { name: "A", transforms: "D3: velocity = 10" },
    { quantizePitch: "D3" },
    { quantize: 0 },
  ])("says nothing for %o", async (args) => {
    expect(await detailOf(args)).not.toContain("frozen");
  });

  it.each([
    { transforms: "velocity = 10" },
    { preTransforms: "v0" },
    { quantize: 1 },
    { quantizeGrid: "1/8" },
  ])("says nothing for %o on a clip with no notes", async (args) => {
    holdNotes([]);

    expect(await detailOf(args)).not.toContain("frozen");
  });

  it.each([
    { looping: true },
    { name: "A", looping: true, warping: false },
    { transforms: "gain = 0" },
  ])("says nothing for a warped audio clip's %o", async (args) => {
    setupAudioClipMock(mocks.clip123, { file_path: "a.wav", gain: 0.4 });

    expect(await detailOf(args)).not.toContain("frozen");
  });

  it("says so when looping turns an audio clip's warp on", async () => {
    setupAudioClipMock(mocks.clip123, { file_path: "a.wav", warping: 0 });

    expect(await detailOf({ looping: true })).toContain(NOTE);
  });

  describe("when Live fails partway", () => {
    it("says so for notes that landed first", async () => {
      holdNotes([C3], "quantize");

      const detail = await detailOf({ notes: "D3 1|1", quantize: 1 });

      expect(detail).toContain("already changed: notes");
      expect(detail).toContain(NOTE);
    });

    it("says nothing when only a rename landed", async () => {
      holdNotes([C3], "quantize");

      const detail = await detailOf({ name: "A", quantize: 1 });

      expect(detail).toContain("already changed: name");
      expect(detail).not.toContain("frozen");
    });
  });

  it("says the notes code wrote aren't heard", async () => {
    vi.mocked(executeNoteCode).mockResolvedValue(
      codeExecSuccess([codeNote(62, 0)]),
    );

    expect(await detailOf({ code: "return notes" })).toContain(NOTE);
  });

  it("says nothing when the code failed", async () => {
    vi.mocked(executeNoteCode).mockResolvedValue(codeExecFailure("boom"));

    const detail = await detailOf({ name: "A", code: "return notes" });

    expect(detail).toContain("boom");
    expect(detail).not.toContain("frozen");
  });

  it("names the freeze once when a refused move comes with a rename", async () => {
    const detail = await detailOf({ name: "A", toPath: "t0/s4" });

    expect(detail.match(/frozen/g)).toHaveLength(1);
    expect(detail).toContain("ask the user to unfreeze it");
  });

  describe("envelopes", () => {
    it.each([
      ["a device param", DEVICE_PARAM],
      ["a rack chain's volume", CHAIN_VOLUME],
    ])("says %s isn't heard", async (_, target) => {
      expect(await detailOf({ envelopes: `${target}: 1|1 0.5` })).toContain(
        NOTE,
      );
      expect(requestNode).toHaveBeenCalledOnce();
    });

    it("says so when one line of several is a device param", async () => {
      expect(
        await detailOf({
          envelopes: `volume: 1|1 0.5\n${DEVICE_PARAM}: 1|1 0.5`,
        }),
      ).toContain(NOTE);
    });

    it("says nothing for the track's own mixer, which plays live", async () => {
      expect(
        await detailOf({
          envelopes: "volume: 1|1 0.5\npan: 1|1 0.5\nsend0: 1|1 0.5",
        }),
      ).not.toContain("frozen");
      expect(requestNode).toHaveBeenCalledTimes(3);
    });

    it("says nothing when the device line was refused", async () => {
      vi.mocked(requestNode).mockResolvedValue({
        success: true,
        result: { available: true, error: "no such parameter" },
      });

      expect(
        await detailOf({ envelopes: `${DEVICE_PARAM}: 1|1 0.5` }),
      ).not.toContain("frozen");
    });

    it("says nothing when there was no envelope to clear", async () => {
      answerEnvelopeRoutes({ cleared: false });

      const detail = await detailOf({ envelopes: `${DEVICE_PARAM}:` });

      expect(detail).toContain("no envelope to clear");
      expect(detail).not.toContain("frozen");
    });
  });
});
