// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

// Mixer lines on an arrangement clip whose track has no instrument: Live gives
// such a track's mixer no lane, so the lines are refused before the stamp.

import { beforeEach, describe, expect, it, vi } from "vitest";
import { requestNode } from "#src/live-api-adapter/protocols/node-request-v8-protocol.ts";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import { registerMockObject } from "#src/test/mocks/mock-registry.ts";
import { updateClip } from "#src/tools/clip/update/update-clip.ts";
import { ENVELOPE_ROUTES } from "#src/tools/clip/envelopes/remote-script-envelope-contract.ts";
import { answerEnvelopeRoutes } from "#src/tools/clip/envelopes/tests/envelope-route-test-helpers.ts";
import { CLIP_ID, registerLaneWorld } from "./lane-world-test-helpers.ts";

vi.mock(
  import("#src/live-api-adapter/protocols/node-request-v8-protocol.ts"),
  () => ({
    requestNode: vi.fn(),
    handleNodeResponse: vi.fn(),
  }),
);

/**
 * @param target - The line's target
 * @returns What the entry says about it
 */
function refused(target: string): string {
  return `envelope "${target}": not written: the track has no instrument, so its mixer can't be automated on the arrangement; add one first`;
}

describe("updateClip - mixer envelopes on an arrangement clip of a track with no instrument", () => {
  beforeEach(() => {
    answerEnvelopeRoutes();
    registerMockObject("471", {
      path: `${livePath.track(0).mixerDevice()} volume`,
      type: "DeviceParameter",
    });
    registerMockObject("472", {
      path: livePath.track(0).device(0).parameter(3),
      type: "DeviceParameter",
    });
  });

  it.each(["volume", "pan", "send0", "471"])(
    "refuses %s and changes nothing",
    async (target) => {
      const world = registerLaneWorld({ noInstrument: true });

      const result = await updateClip({
        id: CLIP_ID,
        envelopes: `${target}: 1|1 0 / 3|1 1`,
      });

      expect(result).toStrictEqual({
        id: CLIP_ID,
        path: "t0[5|1]",
        envelopes: 0,
        detail: `${refused(target)}; the clip and its lane are unchanged`,
      });
      expect(requestNode).not.toHaveBeenCalled();
      expect(world.copies).toStrictEqual([]);
      expect(world.scratchClipLeft()).toBe(false);
    },
  );

  it("still writes a device parameter's line", async () => {
    registerLaneWorld({ noInstrument: true });

    const result = await updateClip({
      id: CLIP_ID,
      envelopes: "pan: 1|1 0.5\n472: 1|1 0.5",
    });

    expect(result).toStrictEqual({
      id: "802",
      path: "t0[5|1]",
      envelopes: 1,
      detail: refused("pan"),
    });
    expect(
      vi
        .mocked(requestNode)
        .mock.calls.filter(([route]) => route === ENVELOPE_ROUTES.write),
    ).toHaveLength(1);
  });
});
