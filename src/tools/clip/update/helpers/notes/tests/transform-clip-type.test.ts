// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from "vitest";
import {
  setupMidiClipMock,
  setupUpdateClipMocks,
} from "#src/tools/clip/update/helpers/update-clip-test-helpers.ts";
import { type ProcessSingleClipUpdateParams } from "../../batch/process-single-clip-update.ts";
import {
  clipIgnoredParams,
  newClipReasons,
} from "../../entries/clip-reasons.ts";
import { checkTransformsForClipType } from "../transform-clip-type.ts";

/**
 * The params of a MIDI clip's update, with just the transforms the test varies.
 * @param transforms - What the call sent
 * @returns The params, and the reasons the check adds to
 */
function midiUpdate(
  transforms: Partial<
    Pick<
      ProcessSingleClipUpdateParams,
      "transformString" | "preTransformString"
    >
  >,
): {
  params: ProcessSingleClipUpdateParams;
  reasons: ReturnType<typeof newClipReasons>;
} {
  const mocks = setupUpdateClipMocks();

  setupMidiClipMock(mocks.clip123);

  const reasons = newClipReasons();
  const params = {
    clip: LiveAPI.from("id 123"),
    reasons,
    ...transforms,
  } as ProcessSingleClipUpdateParams;

  return { params, reasons };
}

describe("checkTransformsForClipType", () => {
  it("asks Live nothing when the call sent no transforms", () => {
    const { params } = midiUpdate({});
    const read = vi.spyOn(params.clip, "getProperty");

    expect(checkTransformsForClipType(params)).toBe(params);
    expect(read).not.toHaveBeenCalled();
  });

  it("drops a pre-transform that doesn't apply to the clip, and says so", () => {
    const { params, reasons } = midiUpdate({ preTransformString: "gain = 3" });
    const checked = checkTransformsForClipType(params);

    expect(checked.preTransformString).toBeUndefined();
    expect([...clipIgnoredParams(reasons, "123")]).toStrictEqual([
      "preTransforms",
    ]);
  });
});
