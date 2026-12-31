// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

// The whole-call split warning is about positions no clip in the call spans. A
// clip that can't be cut still spans its positions, and its entry says why.

import { describe, expect, it } from "vitest";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import { capturedWarnings } from "#src/shared/max/v8-warning-capture.ts";
import { registerMockObject } from "#src/test/mocks/mock-registry.ts";
import {
  setupClipSplittingMocks,
  setupSplittingClipGetMock,
} from "#src/tools/shared/arrangement/tests/helpers/arrangement-splitting-test-helpers.ts";
import { updateClip } from "#src/tools/clip/update/update-clip.ts";

type Refused = "frozen MIDI" | "frozen audio" | "take lane" | "session";

/**
 * clip_1 can be cut and spans 1|1 to 5|1. clip_2, on another track, can't be,
 * and spans 7|1 to 13|1 unless it is a session clip.
 * @param refused - Why clip_2 can't be cut
 */
function setupClips(refused: Refused): void {
  setupClipSplittingMocks("clip_1");

  const track = livePath.track(1);

  registerMockObject("track_1", {
    path: track,
    type: "Track",
    properties: { is_frozen: refused.startsWith("frozen") ? 1 : 0 },
  });

  const paths = {
    "frozen MIDI": track.arrangementClip(0),
    "frozen audio": track.arrangementClip(0),
    "take lane": track.takeLane(0).arrangementClip(0),
    session: track.clipSlot(0).clip(),
  };
  const clip = registerMockObject("clip_2", {
    path: paths[refused],
    type: "Clip",
  });

  setupSplittingClipGetMock("clip_2", {
    isMidi: refused !== "frozen audio",
    startTime: 24,
    endTime: 48,
  });
  clip.properties.is_arrangement_clip = refused === "session" ? 0 : 1;
}

/**
 * Cut both clips.
 * @param arrangementSplit - Where to
 * @returns The call's warnings
 */
async function warningsOfSplit(arrangementSplit: string): Promise<string[]> {
  const entries = await updateClip({ id: "clip_1,clip_2", arrangementSplit });

  expect(entries).toContainEqual(
    expect.objectContaining({ id: "clip_2", ok: false }),
  );

  return capturedWarnings();
}

describe("updateClip - the split warning when a clip was refused", () => {
  describe.each(["frozen MIDI", "frozen audio", "take lane"] as const)(
    "%s clip",
    (refused) => {
      it.each(["2|1,9|1", "9|1"])(
        "says nothing of a position only it spans (%s)",
        async (points) => {
          setupClips(refused);

          expect(await warningsOfSplit(points)).toStrictEqual([]);
        },
      );

      it("names a position no clip spans", async () => {
        setupClips(refused);

        expect(await warningsOfSplit("9|1,50|1")).toStrictEqual([
          "arrangementSplit cut nothing at 50|1: no clip in the call spans it.",
        ]);
      });

      it("lists its span when no position falls inside any clip", async () => {
        setupClips(refused);

        expect(await warningsOfSplit("50|1")).toStrictEqual([
          "arrangementSplit cut nothing: no split point falls inside any of the clips. Positions are on the song timeline; the clips span clip_1 (1|1 to 5|1), clip_2 (7|1 to 13|1).",
        ]);
      });
    },
  );

  it("leaves a session clip out: it spans no position", async () => {
    setupClips("session");

    expect(await warningsOfSplit("9|1")).toStrictEqual([
      "arrangementSplit cut nothing: no split point falls inside any of the clips. Positions are on the song timeline; the clips span clip_1 (1|1 to 5|1).",
    ]);
  });
});
