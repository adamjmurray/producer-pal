// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { beforeEach, describe, expect, it, vi } from "vitest";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import { registerMockObject } from "#src/test/mocks/mock-registry.ts";
import * as duplicateTarget from "#src/tools/shared/arrangement/arrangement-duplicate-target.ts";
import * as takeLanes from "#src/tools/shared/arrangement/helpers/take-lanes.ts";
import * as recreate from "#src/tools/shared/clip/recreate-clip.ts";
import {
  type ClipReasons,
  newClipReasons,
} from "../../../helpers/entries/clip-reasons.ts";
import { placeMovedClip } from "../../../helpers/arrangement/place-moved-clip.ts";

const context = { silenceWavPath: "/silence.wav" };
let reasons: ClipReasons = newClipReasons();

/**
 * A MIDI clip on track 0, on the main lane or a take lane.
 * @param props - Extra clip properties
 * @param onTakeLane - Whether it sits on a take lane
 * @returns The clip
 */
function registerSource(
  props: Record<string, unknown> = {},
  onTakeLane = false,
): LiveAPI {
  const track = livePath.track(0);

  registerMockObject("src", {
    path: onTakeLane
      ? track.takeLane(0).arrangementClip(0)
      : track.arrangementClip(0),
    type: "Clip",
    properties: {
      is_arrangement_clip: 1,
      is_midi_clip: 1,
      start_time: 0,
      end_time: 4,
      ...props,
    },
  });
  registerMockObject("track-0", { path: track, type: "Track" });
  registerMockObject("track-1", {
    path: livePath.track(1),
    type: "Track",
    properties: { has_midi_input: 1 },
  });

  return LiveAPI.from("src");
}

/**
 * Place the clip on track 1's main lane, or its own track when `destination`
 * is null.
 * @param clip - The clip to move
 * @param destination - Where it goes
 * @returns The placed clip, or null
 */
function place(
  clip: LiveAPI,
  destination: { trackIndex: number; takeLane: null } | null,
): LiveAPI | null {
  reasons = newClipReasons();

  return placeMovedClip({
    clip,
    destination,
    destTrackIndex: destination?.trackIndex ?? 0,
    targetBeats: 32,
    isMidiClip: true,
    context,
    reasons,
  });
}

describe("placeMovedClip", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  describe("a move to another track", () => {
    const toTrack1 = { trackIndex: 1, takeLane: null } as const;

    /**
     * Run a move whose placement answers with a copy that does or doesn't exist.
     * @param hasEnvelopes - 1 for a clip with envelopes
     * @param copyExists - Whether Live made the copy
     */
    function moveWithCopy(hasEnvelopes: number, copyExists: boolean): void {
      const clip = registerSource({ has_envelopes: hasEnvelopes });

      vi.spyOn(duplicateTarget, "duplicateToArrangementTarget").mockReturnValue(
        { exists: () => copyExists } as unknown as LiveAPI,
      );
      place(clip, toTrack1);
    }

    it("keeps the dropped-envelopes note for a copy that exists", () => {
      moveWithCopy(1, true);

      expect(reasons.envelopeLosses.get("src")).toStrictEqual(
        expect.any(String),
      );
    });

    // Nothing says the note for a copy that isn't there, but a later copy of
    // the same clip would.
    it("keeps no note when Live made no copy", () => {
      moveWithCopy(1, false);

      expect(reasons.envelopeLosses.get("src")).toBeUndefined();
    });
  });

  it("promotes a take-lane clip to its own track's main lane when no lane is named", () => {
    const clip = registerSource({}, true);
    const copy = { exists: () => true } as unknown as LiveAPI;
    const recreateSpy = vi
      .spyOn(recreate, "recreateClip")
      .mockReturnValue(copy);

    expect(place(clip, null)).toBe(copy);
    expect(recreateSpy.mock.calls[0]?.[1].path).toBe(String(livePath.track(0)));
    expect(recreateSpy.mock.calls[0]?.[2]).toBe(32);
  });

  it("says only why a take lane was refused when it made no lane first", () => {
    const clip = registerSource();

    vi.spyOn(takeLanes, "resolveTakeLane").mockImplementation(() => {
      throw new Error("no room");
    });

    expect(place(clip, { trackIndex: 1, takeLane: 3 } as never)).toBeNull();
    expect(reasons.said.get("src")).toStrictEqual(["not moved: no room"]);
    expect(reasons.created.has("src")).toBe(false);
    expect(reasons.landed.has("src")).toBe(false);
  });
});
