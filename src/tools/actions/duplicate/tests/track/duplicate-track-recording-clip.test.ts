// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

// Live makes no copy of a track while one of its session clips records, and
// says nothing. The reason names the clip.

import { describe, expect, it, vi } from "vitest";
import "../duplicate-mocks-test-helpers.ts";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import { duplicate } from "#src/tools/actions/duplicate/duplicate.ts";
import { remoteScriptDown } from "#src/tools/actions/duplicate/helpers/device/remote-script-down-test-helpers.ts";
import {
  children,
  registerClipSlot,
  registerMockObject,
  type RegisteredMockObject,
  registerTrackCopySet,
  type TrackCopySet,
} from "#src/tools/actions/duplicate/helpers/duplicate-test-helpers.ts";

vi.mock(
  import("#src/live-api-adapter/protocols/node-request-v8-protocol.ts"),
  () => ({
    requestNode: vi.fn(),
    handleNodeResponse: vi.fn(),
  }),
);

/**
 * Give a track a finished clip in scene 0, and one in scene 1.
 * @param set - The Live Set
 * @param id - The track's id
 * @param trackIndex - Where it is
 * @param recording - Whether the second clip is recording
 * @returns The second clip
 */
function giveClips(
  set: TrackCopySet,
  id: string,
  trackIndex: number,
  recording: boolean,
): RegisteredMockObject {
  const track = set.tracks.get(id) as RegisteredMockObject;

  track.properties.clip_slots = children(
    `live_set/tracks/${trackIndex}/clip_slots/0`,
    `live_set/tracks/${trackIndex}/clip_slots/1`,
  );
  registerClipSlot(trackIndex, 0, true, { is_recording: 0 });

  return registerClipSlot(trackIndex, 1, true, {
    is_recording: recording ? 1 : 0,
  });
}

describe("duplicate - a track holding a recording clip", () => {
  it("names the clip, for every copy Live didn't make", async () => {
    giveClips(
      registerTrackCopySet(["a", "b"], undefined, [1, 2]),
      "b",
      1,
      true,
    );

    const detail =
      "Live can't copy t1 while the clip at t1/s1 is still recording; try again once it stops";

    expect(await duplicate({ type: "track", id: "b", count: 2 })).toStrictEqual(
      [
        { id: "b", ok: false, detail },
        { id: "b", ok: false, detail },
      ],
    );
  });

  it("looks at the tracks inside a group track", async () => {
    const set = registerTrackCopySet(
      ["group", "inner", "deep", "outside"],
      { index: 0, members: 2, inner: { offset: 1, members: 1 } },
      [1, 2],
    );

    giveClips(set, "outside", 3, true);

    await expect(duplicate({ type: "track", id: "group" })).rejects.toThrow(
      "Live made no copy of t0",
    );

    giveClips(set, "deep", 2, true);

    await expect(duplicate({ type: "track", id: "group" })).rejects.toThrow(
      "Live can't copy t0 while the clip at t2/s1 is still recording; try again once it stops",
    );
  });

  it("says only that there is no copy when nothing records", async () => {
    giveClips(registerTrackCopySet(["a"], undefined, [1]), "a", 0, false);

    await expect(duplicate({ type: "track", id: "a" })).rejects.toThrow(
      "Live made no copy of t0",
    );
  });

  it("keeps Live's own message when it threw", async () => {
    const set = registerTrackCopySet(["a"]);

    giveClips(set, "a", 0, true);

    set.liveSet.methods.duplicate_track = () => {
      throw new Error("Live is unhappy");
    };

    await expect(duplicate({ type: "track", id: "a" })).rejects.toThrow(
      /^Live is unhappy$/,
    );
  });

  it("doesn't look for one when the copy is made", async () => {
    const clip = giveClips(registerTrackCopySet(["a"]), "a", 0, false);

    expect(await duplicate({ type: "track", id: "a" })).toStrictEqual({
      id: "copy-1",
      path: "t1",
      clips: [],
    });
    expect(clip.get).not.toHaveBeenCalledWith("is_recording");
  });

  it("gives a device copy that needs a temp track the same reason", async () => {
    remoteScriptDown();

    const set = registerTrackCopySet(["a"], undefined, [1]);

    giveClips(set, "a", 0, true);
    registerMockObject("device1", {
      path: livePath.track(0).device(0),
      type: "PluginDevice",
    });

    await expect(duplicate({ type: "device", id: "device1" })).rejects.toThrow(
      "Live can't copy t0 while the clip at t0/s1 is still recording; try again once it stops",
    );
  });
});
