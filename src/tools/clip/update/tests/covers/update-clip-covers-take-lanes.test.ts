// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// What a write on or to a take lane goes over. A move to or from a take lane
// re-creates the clip, which a step sequencer clip can't be, so its move covers
// nothing; a shortened take-lane clip covers only what it keeps.

import { beforeEach, describe, expect, it } from "vitest";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import { setMidiClipType } from "#src/test/helpers/mock-registry-test-helpers.ts";
import {
  clearMockRegistry,
  lookupMockObject,
  type RegisteredMockObject,
} from "#src/test/mocks/mock-registry.ts";
import { resizesLikeLiveClip } from "#src/test/mocks/registry/mock-clip-resize.ts";
import { type ClipResult } from "#src/tools/clip/helpers/clip-results.ts";
import { updateClip } from "#src/tools/clip/update/update-clip.ts";
import { registerTakeLaneTrack } from "#src/tools/shared/arrangement/tests/helpers/take-lane-test-helpers.ts";
import { registerLiveSet } from "../batch/stacking-track-test-helpers.ts";

const STEP_SEQUENCER = "step sequencer clip";

/**
 * The clips a take lane was seeded with, in lane order.
 * @param track - The track the lane is on
 * @param count - How many clips it holds
 * @returns Their mocks
 */
function laneClips(track: number, count: number): RegisteredMockObject[] {
  return Array.from(
    { length: count },
    (_, index) =>
      lookupMockObject(
        undefined,
        livePath.track(track).takeLane(0).arrangementClip(index),
      ) as RegisteredMockObject,
  );
}

describe("updateClip - what a take-lane move covers", () => {
  beforeEach(() => {
    clearMockRegistry();
    registerLiveSet();
  });

  it("covers only what a shortened take-lane clip keeps, so a clip moved onto the freed end lands", async () => {
    registerTakeLaneTrack({
      initialLanes: 1,
      initialLaneClips: [
        [
          { start: 0, end: 8 },
          { start: 16, end: 20 },
        ],
      ],
    });

    const [shortened, mover] = laneClips(0, 2) as [
      RegisteredMockObject,
      RegisteredMockObject,
    ];

    resizesLikeLiveClip(shortened);

    const result = (await updateClip({
      id: `${mover.id},${shortened.id}`,
      toPath: "t0/l0[2|1],t0/l0[1|1]",
      arrangementLength: "1bar,1bar",
    })) as ClipResult[];

    expect(result).toStrictEqual([
      {
        id: "tl_clip_4",
        path: "t0/l0[2|1]",
        detail:
          "re-created on t0/l0; emptied instead of deleted: Live's API can't remove a clip from a take lane. A muted \"(moved) Take\" was left there — delete it in Live's UI",
      },
      { id: "tl_clip_3", path: "t0/l0[1|1]", detail: "re-created on t0/l0" },
    ]);
  });

  describe("a step sequencer clip that can't be re-created", () => {
    // Two clips on one take lane, the second a step sequencer clip.
    function registerLanePair(): [string, string] {
      registerTakeLaneTrack({
        initialLanes: 1,
        initialLaneClips: [
          [
            { start: 0, end: 4 },
            { start: 8, end: 12 },
          ],
        ],
      });

      const [notes, steps] = laneClips(0, 2) as [
        RegisteredMockObject,
        RegisteredMockObject,
      ];

      setMidiClipType(steps, "step-sequencer");

      return [notes.id, steps.id];
    }

    // Two tracks, a take-lane clip each starting at the same bar, and a take lane
    // to send them to.
    function registerTwoTracks(): [string, string] {
      for (const trackIndex of [0, 1]) {
        registerTakeLaneTrack({
          trackIndex,
          initialLanes: 1,
          initialLaneClips: [[{ start: 8, end: 12 }]],
        });
      }

      registerTakeLaneTrack({ trackIndex: 5, initialLanes: 1 });

      const [first] = laneClips(0, 1) as [RegisteredMockObject];
      const [second] = laneClips(1, 1) as [RegisteredMockObject];

      setMidiClipType(second, "step-sequencer");

      return [first.id, second.id];
    }

    it.each([
      [
        "moved along its own take lane",
        registerLanePair,
        { arrangementStart: "5|1,5|1" },
      ],
      [
        "moved off its take lane to the main lane",
        registerLanePair,
        { toPath: "t0[17|1],t0[17|1]" },
      ],
      [
        "sent to a take lane with no position, so it keeps its own start",
        registerTwoTracks,
        { toPath: "t5/l0,t5/l0" },
      ],
    ] as const)(
      "covers nothing when it is %s",
      async (_how, register, args) => {
        const [first, second] = register();

        const result = (await updateClip({
          id: `${first},${second}`,
          ...args,
        })) as ClipResult[];

        // The refused move writes over nothing, so the other clip still lands.
        expect(result[0]).not.toHaveProperty("ok");
        expect(result[0]?.detail).toContain("re-created on");
        expect(result[1]).toStrictEqual({
          id: second,
          ok: false,
          detail: expect.stringContaining(STEP_SEQUENCER),
        });
      },
    );
  });
});
