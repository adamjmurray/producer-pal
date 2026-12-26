// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

// A frozen track plays its freeze audio: only an edit to what Live rendered
// into it goes unheard, so only such an edit says so.

import { beforeEach, describe, expect, it, vi } from "vitest";
import { requestNode } from "#src/live-api-adapter/protocols/node-request-v8-protocol.ts";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import { children } from "#src/test/mocks/mock-live-api.ts";
import {
  mockNonExistentObjects,
  registerMockObject,
} from "#src/test/mocks/mock-registry.ts";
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

const NOTE = "track t0 is frozen: not heard until the user unfreezes it";

/** A param of the device at t0/d0. */
const DEVICE_PARAM = "472";

/** Volume of the first chain in the rack at t0/d1. */
const CHAIN_VOLUME = "473";

let mocks: UpdateClipMocks;

const detailOf = async (args: object): Promise<string> => {
  const entry = await updateClip({ id: "123", ...args });

  return (entry as { detail?: string }).detail ?? "";
};

beforeEach(() => {
  mocks = setupUpdateClipMocks();
  setupMidiClipMock(mocks.clip123);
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
    { notes: "C3 1|1" },
    { transforms: "velocity = 10" },
    { preTransforms: "v0" },
    { quantize: 1 },
    { quantizeGrid: "1/8" },
    { duplicateLoop: true },
    { name: "A", notes: "C3 1|1" },
  ])("says a MIDI clip's %o isn't heard", async (args) => {
    expect(await detailOf(args)).toContain(NOTE);
  });

  it.each([
    { gainDb: -6 },
    { pitchShift: 2 },
    { warpMode: "beats" },
    { warping: false },
    { transforms: "gain = -6" },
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
  ])("says nothing for %o", async (args) => {
    expect(await detailOf(args)).not.toContain("frozen");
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
