// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

// A MIDI clip that grows over another clears it with create_midi_clip, which a
// frozen track refuses. So that is refused before anything is written. Nor can an
// audio clip clear one there: Live stops it at the next clip.

import { beforeEach, describe, expect, it } from "vitest";
import { type RegisteredMockObject } from "#src/test/mocks/mock-registry.ts";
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
 * @param nextClipStart - Where Live stops the clip growing
 * @returns The clip and track
 */
function setupClip(
  isFrozen: boolean,
  props: Record<string, unknown> = {},
  nextClipStart?: number,
): { sourceClip: RegisteredMockObject; track: RegisteredMockObject } {
  const mocks = setupResizableClip(props, nextClipStart);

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

  it("stops an audio clip at the start of the next one", async () => {
    const { sourceClip, track } = setupClip(
      true,
      {
        is_midi_clip: 0,
        is_audio_clip: 1,
        warping: 1,
        end_time: 2,
        loop_end: 2,
      },
      4,
    );

    registerNeighbourClip(track);
    registerEmptyScene();
    // What a frozen track answers: no clip in the slot, so none to copy.
    track.methods.duplicate_clip_to_arrangement = () => 1;

    expect(
      await updateClip(
        { id: "789", arrangementLength: "3bar" },
        { silenceWavPath: "/silence.wav" },
      ),
    ).toStrictEqual({
      id: "789",
      path: "t0[1|1]",
      detail: "arrangementLength landed at 1bar: Live stopped the clip there",
    });
    expect(sourceClip.properties.end_time).toBe(4);
  });

  it("grows a MIDI clip on an unfrozen track over another", async () => {
    const { sourceClip, track } = setupClip(false);

    registerNeighbourClip(track);

    await updateClip({ id: "789", arrangementLength: "3bar" });

    expect(track.call).toHaveBeenCalledWith("delete_clip", "id temp_midi_1");
    expect(sourceClip.properties.end_time).toBe(12);
  });
});
