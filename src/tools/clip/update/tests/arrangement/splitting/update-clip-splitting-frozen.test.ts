// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

// A cut trims with a clip it creates on the track, which a frozen track refuses
// once the work copy is already made. So it is refused before anything is made.

import { describe, expect, it } from "vitest";
import {
  type RegisteredMockObject,
  lookupMockObject,
  registerMockObject,
} from "#src/test/mocks/mock-registry.ts";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import {
  addArrangementClip,
  registerSecondArrangementClip,
  setupClipSplittingMocks,
  setupSplittingClipGetMock,
} from "#src/tools/shared/arrangement/tests/helpers/arrangement-splitting-test-helpers.ts";
import { registerEmptyScene } from "#src/tools/clip/update/helpers/arrangement/resizable-clip-test-helpers.ts";
import { updateClip } from "#src/tools/clip/update/update-clip.ts";

const REFUSED =
  "arrangementSplit ignored: track t0 (id track_0) is frozen; ask the user to unfreeze it";

/**
 * A 4-bar arrangement clip on a track.
 * @param isMidi - Whether it is a MIDI clip
 * @param isFrozen - Whether its track is frozen
 * @returns The track
 */
function setupClip(isMidi: boolean, isFrozen: boolean): RegisteredMockObject {
  const { trackMock } = setupClipSplittingMocks("clip_1", { isMidi }).callState;

  trackMock.properties.is_frozen = isFrozen ? 1 : 0;

  return trackMock;
}

/**
 * How many copies the call made on the track.
 * @param track - The track
 * @returns The count
 */
function copiesMadeOn(track: RegisteredMockObject): number {
  return track.call.mock.calls.filter(
    ([method]) => method === "duplicate_clip_to_arrangement",
  ).length;
}

describe("updateClip - splitting on a frozen track", () => {
  it.each([
    ["a MIDI", "arrangementSplit", true],
    ["a MIDI", "split", true],
    ["an audio", "arrangementSplit", false],
    ["an audio", "split", false],
  ])("refuses %s clip's %s and makes nothing", async (_case, param, isMidi) => {
    const track = setupClip(isMidi, true);

    await expect(updateClip({ id: "clip_1", [param]: "2|1" })).rejects.toThrow(
      REFUSED.replace("arrangementSplit", param),
    );
    expect(track.call).not.toHaveBeenCalled();
  });

  it("refuses a MIDI clip named by path", async () => {
    const track = setupClip(true, true);

    await expect(
      updateClip({ path: "t0[1|1]", arrangementSplit: "2|1" }),
    ).rejects.toThrow(REFUSED);
    expect(track.call).not.toHaveBeenCalled();
  });

  it("refuses each of two MIDI clips on the track", async () => {
    const track = setupClip(true, true);

    registerSecondArrangementClip("clip_2", { startTime: 16, endTime: 32 });
    addArrangementClip(track, "clip_2");

    expect(
      await updateClip({ id: "clip_1,clip_2", arrangementSplit: "2|1,6|1" }),
    ).toStrictEqual([
      { id: "clip_1", ok: false, detail: REFUSED },
      { id: "clip_2", ok: false, detail: REFUSED },
    ]);
    expect(track.call).not.toHaveBeenCalled();
  });

  it("still writes the call's other params, with no note about hearing them", async () => {
    const track = setupClip(true, true);

    expect(
      await updateClip({ id: "clip_1", arrangementSplit: "2|1", name: "A" }),
    ).toStrictEqual({ id: "clip_1", path: "t0[1|1]", detail: REFUSED });
    expect(lookupMockObject("clip_1")?.set).toHaveBeenCalledWith("name", "A");
    expect(track.call).not.toHaveBeenCalled();
  });

  it("cuts the call's other clips", async () => {
    const track = setupClip(true, false);

    registerMockObject("frozen_track", {
      path: livePath.track(1),
      type: "Track",
      properties: { is_frozen: 1, arrangement_clips: ["id", "clip_2"] },
    });
    registerMockObject("clip_2", {
      path: livePath.track(1).arrangementClip(0),
      type: "Clip",
    });
    setupSplittingClipGetMock("clip_2");

    const entries = await updateClip({
      id: "clip_2,clip_1",
      arrangementSplit: "2|1",
    });

    expect(entries).toStrictEqual([
      {
        id: "clip_2",
        ok: false,
        detail: REFUSED.replace("t0 (id track_0)", "t1 (id frozen_track)"),
      },
      expect.objectContaining({ id: "clip_1" }),
      expect.objectContaining({ path: "t0[2|1]" }),
    ]);
    expect(copiesMadeOn(track)).toBeGreaterThan(0);
  });

  it.each([
    ["an audio", false],
    ["a MIDI", true],
  ])("cuts %s clip on an unfrozen track", async (_case, isMidi) => {
    const track = setupClip(isMidi, false);

    registerEmptyScene();

    const entries = await updateClip(
      { id: "clip_1", arrangementSplit: "2|1" },
      { silenceWavPath: "/silence.wav" },
    );

    expect(JSON.stringify(entries)).not.toContain("frozen");
    expect(copiesMadeOn(track)).toBeGreaterThan(0);
  });
});
