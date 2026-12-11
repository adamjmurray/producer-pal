// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// A destination past the take-lane cap is skipped before anything is worked out
// for it, so the cap stays the reason it gives.

import { beforeEach, describe, expect, it, vi } from "vitest";
import { MAX_TAKE_LANES } from "#src/tools/constants.ts";
import { takeLaneCapacityMessage } from "#src/tools/shared/arrangement/helpers/take-lanes.ts";
import { registerTakeLaneTrack } from "#src/tools/shared/arrangement/tests/helpers/take-lane-test-helpers.ts";
import { createClip } from "../../create-clip.ts";
import {
  registerArrangementTrack,
  registerLiveSetInFourFour,
} from "../create-clip-test-helpers.ts";

vi.mock(import("#src/shared/max/v8-max-console.ts"), () => ({
  maxError: vi.fn(),
  maxLog: vi.fn(),
  emitWarning: vi.fn(),
}));

describe("createClip - destinations past the take-lane cap", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("gives the cap, not a start past the end, as the reason", async () => {
    registerLiveSetInFourFour();
    registerTakeLaneTrack({ initialLanes: MAX_TAKE_LANES });
    registerArrangementTrack(1);

    const result = (await createClip({
      path: `t0/l${MAX_TAKE_LANES}[1|1],t1[1|1]`,
      start: "3|1,1|1",
      notes: "C3 1|1",
    })) as Array<{ ok?: false; detail?: string }>;

    expect(result[0]).toStrictEqual({
      path: `t0/l${MAX_TAKE_LANES}[1|1]`,
      ok: false,
      detail: takeLaneCapacityMessage(MAX_TAKE_LANES),
    });
    expect(result[1]).not.toHaveProperty("ok");
  });

  it("counts no lanes on a track that already refused the clip", async () => {
    registerLiveSetInFourFour();

    registerTakeLaneTrack({
      initialLanes: MAX_TAKE_LANES,
      hasMidiInput: 0,
    });

    registerArrangementTrack(1);

    const result = (await createClip({
      path: `t0/l${MAX_TAKE_LANES}[1|1],t1[1|1]`,
      notes: "C3 1|1",
    })) as Array<{ ok?: false; detail?: string }>;

    expect(result[0]).toStrictEqual({
      path: `t0/l${MAX_TAKE_LANES}[1|1]`,
      ok: false,
      detail: expect.stringContaining("a MIDI clip needs a MIDI track"),
    });
  });
});
