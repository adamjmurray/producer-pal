// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// What a move says about the clips its landing displaced, and what it writes to
// the call's landing log, when the placement is a stand-in that changes the
// lane the way Live would.

import { beforeEach, describe, expect, it, vi } from "vitest";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import { children } from "#src/test/mocks/mock-live-api.ts";
import {
  registerMockObject,
  type RegisteredMockObject,
} from "#src/test/mocks/mock-registry.ts";
import {
  type LandingLog,
  newLandingLog,
} from "#src/tools/shared/clip/landings/landing-log.ts";
import { handleArrangementStartOperation } from "../../../helpers/arrangement/arrangement-move.ts";
import * as placeMovedClipModule from "../../../helpers/arrangement/place-moved-clip.ts";
import {
  type ClipReasons,
  newClipReasons,
} from "../../../helpers/entries/clip-reasons.ts";
import { joinedClipReason } from "../../../helpers/update-clip-test-helpers.ts";
import { registerLiveSet } from "../../batch/stacking-track-test-helpers.ts";

const track = livePath.track(0);

interface Lane {
  trackProps: Record<string, unknown>;
  src: RegisteredMockObject;
  neighbour: RegisteredMockObject;
}

/**
 * Track 0 with the clip to move (beats 0-4) and a neighbour (beats 8-16).
 * @returns The lane's pieces, which a placement stand-in can change
 */
function registerLane(): Lane {
  registerLiveSet();

  const trackProps: Record<string, unknown> = {
    track_index: 0,
    arrangement_clips: children("src", "neighbour"),
  };

  registerMockObject("track-0", {
    path: track,
    type: "Track",
    properties: trackProps,
  });

  const clipProps = { is_arrangement_clip: 1, is_midi_clip: 1 };
  const src = registerMockObject("src", {
    path: track.arrangementClip(0),
    type: "Clip",
    properties: { ...clipProps, start_time: 0, end_time: 4 },
  });
  const neighbour = registerMockObject("neighbour", {
    path: track.arrangementClip(1),
    type: "Clip",
    properties: { ...clipProps, start_time: 8, end_time: 16 },
  });

  return { trackProps, src, neighbour };
}

/**
 * Register a clip Live made, and list it on the track.
 * @param lane - The lane
 * @param id - The new clip's id
 * @param ids - The track's clips now, in order
 * @param span - Where the new clip sits, as [start, end] in beats
 */
function addClip(
  lane: Lane,
  id: string,
  ids: string[],
  span: [number, number],
): void {
  registerMockObject(id, {
    path: track.arrangementClip(ids.indexOf(id)),
    type: "Clip",
    properties: {
      is_arrangement_clip: 1,
      is_midi_clip: 1,
      start_time: span[0],
      end_time: span[1],
    },
  });
  lane.trackProps.arrangement_clips = children(...ids);
}

let reasons: ClipReasons = newClipReasons();

/**
 * Move the clip "src" to a beat, with the placement replaced by `place`.
 * @param target - Where it goes, in beats
 * @param place - What Live does; returns the copy, or null
 * @returns What the call has written
 */
function move(target: number, place: () => LiveAPI | null): LandingLog {
  const landings = newLandingLog();

  reasons = newClipReasons();
  vi.spyOn(placeMovedClipModule, "placeMovedClip").mockImplementation(place);
  handleArrangementStartOperation({
    clip: LiveAPI.from("src"),
    arrangementStartBeats: target,
    destination: null,
    landings,
    isMidiClip: true,
    context: { silenceWavPath: "/silence.wav" },
    reasons,
  });

  return landings;
}

describe("handleArrangementStartOperation - what the landing displaced", () => {
  let lane: Lane;

  beforeEach(() => {
    vi.restoreAllMocks();
    lane = registerLane();
  });

  it("says a clip the copy landed inside was split around the copy", () => {
    move(10, () => {
      lane.neighbour.properties.end_time = 10;
      addClip(lane, "copy", ["src", "neighbour", "copy", "tail"], [10, 14]);
      addClip(lane, "tail", ["src", "neighbour", "copy", "tail"], [14, 16]);

      return LiveAPI.from("copy");
    });

    expect(joinedClipReason(reasons, "src")).toBe(
      "split the clip at t0[3|1] into t0[3|1] and t0[4|3]",
    );
  });

  // A re-create that stopped partway cleared the span it was headed for, though
  // it left no clip the move can name.
  it("says what a partial landing cleared, and logs the span as written", () => {
    const landings = move(8, () => {
      lane.neighbour.properties.start_time = 12;

      return null;
    });

    expect(joinedClipReason(reasons, "src")).toBe(
      "shortened the clip at t0[4|1]",
    );
    expect(landings.written).toStrictEqual([
      expect.objectContaining({
        lane: { kind: "track", trackIndex: 0 },
        start: 8,
        end: 12,
      }),
    ]);
  });

  it("logs nothing when a landing that made no copy displaced nothing", () => {
    const landings = move(8, () => null);

    expect(joinedClipReason(reasons, "src")).toBe("");
    expect(landings.written).toStrictEqual([]);
  });

  it("leaves what a partial landing did to the moved clip itself to its own entry", () => {
    const landings = move(2, () => {
      lane.src.properties.end_time = 2;

      return null;
    });

    expect(joinedClipReason(reasons, "src")).toBe("");
    expect(landings.written).toStrictEqual([]);
  });

  it("logs a copy it can't measure as a write over the whole lane", () => {
    const landings = move(10, () => {
      addClip(lane, "copy", ["src", "neighbour", "copy"], [10, 14]);
      // Live answered with a start but no end.
      lane.src.properties.end_time = 4;
      registerMockObject("copy", {
        path: track.arrangementClip(2),
        type: "Clip",
        properties: { start_time: 10, end_time: null },
      });

      return LiveAPI.from("copy");
    });

    expect([...landings.landed.keys()]).toStrictEqual([]);
    expect(landings.written).toStrictEqual([
      expect.objectContaining({ start: -Infinity, end: Infinity }),
    ]);
  });
});
