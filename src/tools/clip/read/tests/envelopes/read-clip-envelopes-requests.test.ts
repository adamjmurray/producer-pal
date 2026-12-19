// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// What an `envelopes` read asks the remote script, and which entries it reads
// automation for.

import { beforeEach, describe, expect, it, vi } from "vitest";
import { requestNode } from "#src/live-api-adapter/protocols/node-request-v8-protocol.ts";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import { ENVELOPE_ROUTES } from "#src/tools/clip/envelopes/remote-script-envelope-contract.ts";
import {
  mockNonExistentObjects,
  registerMockObject,
} from "#src/test/mocks/mock-registry.ts";
import {
  type ReadClipResult,
  readClip,
} from "#src/tools/clip/read/read-clip.ts";
import { setupMidiClipMock } from "../read-clip-test-helpers.ts";

vi.mock(
  import("#src/live-api-adapter/protocols/node-request-v8-protocol.ts"),
  () => ({
    requestNode: vi.fn(),
    handleNodeResponse: vi.fn(),
  }),
);

const VOLUME = {
  name: "Track Volume",
  min: 0,
  max: 1,
  value: 0.5,
  display: "-6.0 dB",
  quantized: false,
  enabled: true,
  automation_state: 1,
};

/** One automated parameter: the track's volume, with one point. */
function answerWithTrackVolume(): void {
  vi.mocked(requestNode).mockImplementation(async (route) =>
    route === ENVELOPE_ROUTES.list
      ? {
          success: true,
          result: {
            available: true,
            result: {
              envelopes: [
                { parameter_name: "volume", parameter: VOLUME, event_count: 1 },
              ],
            },
          },
        }
      : {
          success: true,
          result: {
            available: true,
            result: {
              exists: true,
              parameter: VOLUME,
              event_count: 1,
              events: [{ time: 0, value: 0.5, display: 0.5, display_str: "0" }],
            },
          },
        },
  );
}

describe("readClip - envelopes requests", () => {
  beforeEach(() => {
    vi.mocked(requestNode).mockReset();
    setupMidiClipMock({
      trackIndex: 0,
      sceneIndex: 1,
      clipId: "clip0",
      clipProps: {
        signature_numerator: 4,
        signature_denominator: 4,
        length: 4,
      },
    });
    registerMockObject("volume-param", {
      path: `${livePath.track(0).mixerDevice()} volume`,
    });
    mockNonExistentObjects();
    answerWithTrackVolume();
  });

  it("sends no device when a mixer parameter is read", async () => {
    await readClip({ path: "t0/s1", include: ["envelopes"] });

    const [, sent] =
      vi
        .mocked(requestNode)
        .mock.calls.find(([route]) => route === ENVELOPE_ROUTES.read) ?? [];

    expect(sent).not.toHaveProperty("device");
  });

  it("reads no automation for an id that named no clip", async () => {
    const [clip, skipped] = (await readClip({
      id: "clip0,ghost",
      include: ["envelopes"],
    })) as ReadClipResult[];

    expect(clip?.envelopes).toHaveLength(1);
    expect(skipped).not.toHaveProperty("envelopes");
  });
});
