// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// Making the lanes a copy needs can stop partway: the lanes already made stay,
// and the entry says so.

import { describe, expect, it } from "vitest";
import "../../duplicate-mocks-test-helpers.ts";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import { children } from "#src/test/mocks/mock-live-api.ts";
import {
  lookupMockObject,
  registerMockObject,
  type RegisteredMockObject,
} from "#src/test/mocks/mock-registry.ts";
import { duplicate } from "#src/tools/actions/duplicate/duplicate.ts";
import {
  registerArrangementSource,
  registerLiveSet,
} from "#src/tools/actions/duplicate/helpers/duplicate-take-lane-test-helpers.ts";
import {
  registerTakeLaneTrack,
  stopMakingTakeLanesAfter,
} from "#src/tools/shared/arrangement/tests/helpers/take-lane-test-helpers.ts";

describe("duplicate - take lanes made on the way to a copy", () => {
  it("says which lanes were made when Live stops before the one asked for", async () => {
    registerLiveSet();
    registerArrangementSource(true);

    // The first lane is made, and the second is where Live gives up.
    stopMakingTakeLanesAfter(registerTakeLaneTrack({ initialLanes: 0 }));

    const result = await duplicate({
      type: "clip",
      id: "src_clip",
      toPath: "t0/l1[1|1]",
    });

    expect(result).toStrictEqual({
      path: "t0/l1[1|1]",
      created: "l0",
      detail: "Live is unhappy; already changed: take lanes made on t0",
    });
  });

  it("names every lane a copy past the end made, once", async () => {
    registerLiveSet();
    registerArrangementSource(true);
    registerTakeLaneTrack({ initialLanes: 0 });

    const result = await duplicate({
      type: "clip",
      id: "src_clip",
      toPath: "t0/l2[1|1],t0/l2[5|1]",
    });

    expect(result).toStrictEqual([
      expect.objectContaining({ path: "t0/l2[1|1]", created: "l0-l2" }),
      expect.not.objectContaining({ created: expect.anything() }),
    ]);
  });

  it("keeps no trace of a lane Live never made", async () => {
    registerLiveSet();
    registerArrangementSource(true);

    registerTakeLaneTrack({ initialLanes: 0 }).methods.create_take_lane =
      () => {
        throw new Error("Live is unhappy");
      };

    await expect(
      duplicate({ type: "clip", id: "src_clip", toPath: "t0/l0[1|1]" }),
    ).rejects.toThrow(/^Live is unhappy$/);
  });

  it("keeps the lane it made on a copy that cleared a clip, then failed", async () => {
    registerLiveSet();
    registerArrangementSource(true);

    const track = registerTakeLaneTrack({ initialLanes: 0 });
    const create = track.methods.create_take_lane as () => unknown;

    // Live made the lane with a clip in it; the copy clears it, then throws.
    track.methods.create_take_lane = () => {
      const made = create();
      const lanePath = livePath.track(0).takeLane(0);
      const lane = lookupMockObject(
        undefined,
        lanePath,
      ) as RegisteredMockObject;

      registerMockObject("old", {
        path: lanePath.arrangementClip(0),
        type: "Clip",
        properties: { start_time: 0, end_time: 4 },
      });
      lane.properties.arrangement_clips = children("old");

      lane.methods.create_midi_clip = () => {
        lane.properties.arrangement_clips = children();
        registerMockObject("old", { path: "" });

        throw new Error("Live is unhappy");
      };

      return made;
    };

    const result = await duplicate({
      type: "clip",
      id: "src_clip",
      toPath: "t0/l0[1|1]",
    });

    expect(result).toStrictEqual({
      path: "t0/l0[1|1]",
      created: "l0",
      detail:
        "the take-lane copy failed: Live is unhappy; overwrote the clip at t0/l0[1|1]",
    });
  });
});
