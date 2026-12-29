// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

// Live drops the automation of a device that changes tracks. A wrapped
// instrument always does, by way of the temp track; an effect only does when
// the rack is on another track.

import { beforeEach, describe, expect, it } from "vitest";
import {
  livePath,
  registerMockObject,
  updateDevice,
} from "../update-device-test-helpers.ts";
import {
  INSTRUMENT_AUTOMATION_GONE,
  VISITOR_AUTOMATION_GONE,
  type MoveFilter,
  registerAudioEffectDevice,
  registerGrowingChainRack,
  registerInstrumentDevice,
  registerTempTrackMocks,
  registerTrack0,
  registerTrackingChain,
} from "./update-device-wrap-in-rack-test-helpers.ts";

/**
 * Register the live_set, its temp track and the new rack's chain.
 * @param ignores - Which moves Live silently ignores
 */
function registerMoves(ignores?: MoveFilter): void {
  registerTrackingChain(registerTempTrackMocks(), ignores);
}

describe("updateDevice - automation a wrap costs", () => {
  beforeEach(() => {
    registerTrack0();
    registerInstrumentDevice("synth", 0);
    registerAudioEffectDevice("effect", 1);
    registerMockObject("track-3", { path: livePath.track(3) });
    registerMockObject("visitor", {
      path: livePath.track(3).device(0),
      type: "Device",
      properties: { type: 2 },
    });
    registerGrowingChainRack(1);
    registerMoves();
  });

  it.each([
    ["an instrument", "synth", INSTRUMENT_AUTOMATION_GONE],
    [
      "an instrument with its effect",
      "synth,effect",
      INSTRUMENT_AUTOMATION_GONE,
    ],
    ["an effect from another track", "effect,visitor", VISITOR_AUTOMATION_GONE],
    [
      "an instrument with an effect from another track",
      "synth,visitor",
      "any automation on the instrument and devices from other tracks is gone",
    ],
  ])("says it once on the rack for %s", (_what, id, detail) => {
    expect(updateDevice({ id, wrapInRack: true })).toHaveProperty(
      "detail",
      detail,
    );
  });

  it("says nothing for an effect wrapped on its own track", () => {
    expect(updateDevice({ id: "effect", wrapInRack: true })).toStrictEqual({
      id: "new-rack",
      type: "audio-effect-rack",
      deviceCount: 1,
    });
  });

  it("says nothing for a device from another track that Live didn't move", () => {
    registerMoves((id) => id === "id visitor");

    expect(
      updateDevice({ id: "effect,visitor", wrapInRack: true }),
    ).toStrictEqual({
      id: "new-rack",
      type: "audio-effect-rack",
      deviceCount: 1,
      detail: 'id "visitor" is not in the rack: Live didn\'t move it',
    });
  });
});
