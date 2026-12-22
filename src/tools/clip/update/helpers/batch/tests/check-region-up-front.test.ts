// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { beforeEach, describe, expect, it } from "vitest";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import {
  clearMockRegistry,
  registerMockObject,
} from "#src/test/mocks/mock-registry.ts";
import { checkRegionUpFront } from "../check-region-up-front.ts";
import { type ProcessSingleClipUpdateParams } from "../process-single-clip-update.ts";

/**
 * Check one clip's region params up front.
 * @param properties - What the clip reads
 * @param params - The region and audio params of the call
 */
function check(
  properties: Record<string, unknown>,
  params: Partial<ProcessSingleClipUpdateParams>,
): void {
  registerMockObject("live-set", {
    path: livePath.liveSet,
    properties: { tempo: 120 },
  });
  registerMockObject("clip", {
    path: livePath.track(0).clipSlot(0).clip(),
    properties: {
      signature_numerator: 4,
      signature_denominator: 4,
      looping: 0,
      start_marker: 0,
      end_marker: 4,
      loop_start: 0,
      loop_end: 4,
      sample_length: 96000,
      sample_rate: 48000,
      ...properties,
    },
  });

  checkRegionUpFront({
    clip: LiveAPI.from("clip"),
    ...params,
  } as ProcessSingleClipUpdateParams);
}

const BAR_ZERO_MESSAGE =
  "bars are 1-indexed: the first bar is bar 1 (e.g. 1|1). Got bar 0.";
const MIDI = { is_audio_clip: 0 };
const UNWARPED_AUDIO = { is_audio_clip: 1, warping: 0 };
const WARPED_AUDIO = { is_audio_clip: 1, warping: 1 };

describe("checkRegionUpFront", () => {
  beforeEach(() => {
    clearMockRegistry();
  });

  it("leaves a call with no region params to the writes that follow", () => {
    expect(() => check(MIDI, { timeSignature: "bad" })).not.toThrow();
  });

  it("checks a first start sent alone", () => {
    expect(() => check(MIDI, { firstStart: "0|1", looping: true })).toThrow(
      BAR_ZERO_MESSAGE,
    );
  });

  it("checks a first start of a clip that is about to loop", () => {
    expect(() =>
      check(UNWARPED_AUDIO, { firstStart: "0|1", looping: true }),
    ).toThrow(BAR_ZERO_MESSAGE);
  });

  it.each([
    ["warping is turned on", UNWARPED_AUDIO, { warping: true }],
    ["warping is turned off", WARPED_AUDIO, { warping: false }],
  ])(
    "leaves a first start unchecked when %s, which stops the clip looping",
    (_label, properties, params) => {
      expect(() =>
        check(properties, { firstStart: "0|1", ...params }),
      ).not.toThrow();
      expect(() =>
        check(properties, { firstStart: "0|1", looping: false, ...params }),
      ).not.toThrow();
    },
  );
});
