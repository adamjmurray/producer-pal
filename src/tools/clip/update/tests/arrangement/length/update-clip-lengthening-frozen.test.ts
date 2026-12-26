// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

// A MIDI clip that grows over another clears it with create_midi_clip, which a
// frozen track refuses. So that is refused before anything is written.

import { beforeEach, describe, expect, it } from "vitest";
import {
  type RegisteredMockObject,
  registerMockObject,
} from "#src/test/mocks/mock-registry.ts";
import {
  registerEmptyScene,
  registerNeighbourClip,
  setupResizableClip,
} from "#src/tools/clip/update/helpers/arrangement/resizable-clip-test-helpers.ts";
import { setupUpdateClipMocks } from "#src/tools/clip/update/helpers/update-clip-test-helpers.ts";
import { updateClip } from "#src/tools/clip/update/update-clip.ts";

/**
 * A 1-bar clip at the start of a track.
 * @param isFrozen - Whether the track is frozen
 * @param props - Clip properties
 * @returns The clip and track
 */
function setupClip(
  isFrozen: boolean,
  props: Record<string, unknown> = {},
): { sourceClip: RegisteredMockObject; track: RegisteredMockObject } {
  const mocks = setupResizableClip(props);

  mocks.track.properties.is_frozen = isFrozen ? 1 : 0;

  return mocks;
}

/**
 * @param track - The track
 * @returns The refusal of a length on it
 */
function refusalOn(track: RegisteredMockObject): string {
  return `arrangementLength ignored: track t0 (id ${track.id}) is frozen; ask the user to unfreeze it`;
}

describe("updateClip - arrangementLength on a frozen track", () => {
  beforeEach(() => {
    setupUpdateClipMocks();
  });

  it.each([
    ["looped", 1],
    ["unlooped", 0],
  ])(
    "refuses a %s MIDI clip that would grow over another",
    async (_case, looping) => {
      const { sourceClip, track } = setupClip(true, { looping });

      registerNeighbourClip(track);

      await expect(
        updateClip({ id: "789", arrangementLength: "3bar" }),
      ).rejects.toThrow(refusalOn(track));
      expect(track.call).not.toHaveBeenCalled();
      expect(sourceClip.set).not.toHaveBeenCalled();
    },
  );

  it("still writes the call's other params", async () => {
    const { sourceClip, track } = setupClip(true);

    registerNeighbourClip(track);

    expect(
      await updateClip({ id: "789", arrangementLength: "3bar", name: "A" }),
    ).toStrictEqual({ id: "789", path: "t0[1|1]", detail: refusalOn(track) });
    expect(sourceClip.set).toHaveBeenCalledWith("name", "A");
    expect(sourceClip.properties.end_time).toBe(4);
  });

  it.each([
    ["grows a MIDI clip into empty space", "3bar", 12],
    ["shortens a MIDI clip", "n/2", 2],
  ])("%s", async (_case, arrangementLength, endTime) => {
    const { sourceClip } = setupClip(true);

    expect(await updateClip({ id: "789", arrangementLength })).toStrictEqual({
      id: "789",
      path: "t0[1|1]",
    });
    expect(sourceClip.properties.end_time).toBe(endTime);
  });

  it("grows a MIDI clip up to the start of the next one", async () => {
    const { sourceClip, track } = setupClip(true, {
      end_time: 2,
      loop_end: 2,
    });

    registerNeighbourClip(track);

    await updateClip({ id: "789", arrangementLength: "1bar" });

    expect(sourceClip.properties.end_time).toBe(4);
  });

  it.each([
    ["an audio clip on a frozen track", true, 0, "silent_copy"],
    ["a MIDI clip on an unfrozen track", false, 1, "temp_midi_1"],
  ])("grows %s over another", async (_case, isFrozen, isMidi, cleared) => {
    const { sourceClip, track } = setupClip(isFrozen, {
      is_midi_clip: isMidi,
      is_audio_clip: 1 - isMidi,
      warping: 1,
    });

    registerNeighbourClip(track);
    registerEmptyScene();
    registerMockObject("silent_copy", { type: "Clip" });
    track.methods.duplicate_clip_to_arrangement = () => ["id", "silent_copy"];

    await updateClip(
      { id: "789", arrangementLength: "3bar" },
      { silenceWavPath: "/silence.wav" },
    );

    expect(track.call).toHaveBeenCalledWith("delete_clip", `id ${cleared}`);
    expect(sourceClip.properties.end_time).toBe(12);
  });
});
