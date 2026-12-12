// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from "vitest";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import { capturedWarnings } from "#src/shared/max/v8-warning-capture.ts";
import { MAX_TAKE_LANES } from "#src/tools/constants.ts";
import {
  aliasTakeLane,
  resolveTakeLane,
  takeLaneTargetsThatFit,
  type ArrangementTrack,
} from "../../helpers/take-lanes.ts";
import { registerTakeLaneTrack } from "../helpers/take-lane-test-helpers.ts";

describe("aliasTakeLane", () => {
  const targets = [
    { trackIndex: 0, takeLane: null },
    null,
    { trackIndex: 1, takeLane: null },
  ];

  it("puts the lane on every destination, leaving an unusable one as it was", () => {
    expect(aliasTakeLane(targets, 3, "path")).toStrictEqual([
      { trackIndex: 0, takeLane: 2 },
      null,
      { trackIndex: 1, takeLane: 2 },
    ]);
  });

  it("leaves every destination alone when one names its own lane", () => {
    const own = [
      { trackIndex: 0, takeLane: 4 },
      { trackIndex: 1, takeLane: null },
    ];

    expect(aliasTakeLane(own, 3, "path")).toStrictEqual(own);
  });

  it("leaves the destinations alone when no lane was asked for", () => {
    expect(aliasTakeLane(targets, 0, "path")).toStrictEqual(targets);
  });
});

describe("resolveTakeLane at the cap", () => {
  it("refuses the first lane past the cap on a track that already holds the most", () => {
    registerTakeLaneTrack({ initialLanes: MAX_TAKE_LANES });

    expect(() =>
      resolveTakeLane(LiveAPI.from(livePath.track(0)), MAX_TAKE_LANES),
    ).toThrow(`take lane "l${MAX_TAKE_LANES}" is out of range`);
  });

  it("says why a name was dropped for a lane that was already there", () => {
    registerTakeLaneTrack({ initialLanes: 1 });
    resolveTakeLane(LiveAPI.from(livePath.track(0)), 0, "Again");

    expect(capturedWarnings()).toStrictEqual([
      "takeLaneName ignored: take lane t0/l0 already exists; rename it with ppal-update-track",
    ]);
  });
});

describe("takeLaneTargetsThatFit", () => {
  it("asks a track for its lane count once, however many destinations are on it", () => {
    registerTakeLaneTrack({ initialLanes: 0 });

    const count = vi.spyOn(LiveAPI.prototype, "getChildCount");
    const targets: ArrangementTrack[] = [
      { trackIndex: 0, takeLane: MAX_TAKE_LANES },
      { trackIndex: 0, takeLane: MAX_TAKE_LANES + 1 },
    ];

    takeLaneTargetsThatFit(targets);

    expect(count).toHaveBeenCalledTimes(1);
  });
});
