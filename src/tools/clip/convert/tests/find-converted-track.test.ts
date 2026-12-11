// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { beforeEach, describe, expect, it, vi } from "vitest";
import { waitUntil } from "#src/shared/max/v8-wait-until.ts";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import { children } from "#src/test/mocks/mock-live-api-property-helpers.ts";
import {
  mockNonExistentObjects,
  registerMockObject,
} from "#src/test/mocks/mock-registry.ts";
import {
  findConvertedParts,
  waitForNewTracks,
} from "#src/tools/clip/convert/find-converted-track.ts";

vi.mock(import("#src/shared/max/v8-wait-until.ts"), () => ({
  waitUntil: vi.fn(() => Promise.resolve(true)),
}));

/**
 * The condition a wait was handed, and how it was told to poll.
 * @returns The predicate and the options of the last wait
 */
function lastWait(): {
  predicate: () => boolean;
  options: { pollingInterval: number; maxRetries: number };
} {
  const [predicate, options] = vi.mocked(waitUntil).mock.lastCall as [
    () => boolean,
    { pollingInterval: number; maxRetries: number },
  ];

  return { predicate, options };
}

describe("waitForNewTracks", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockNonExistentObjects();
    registerMockObject("live-set", {
      path: livePath.liveSet,
      type: "Song",
      properties: { tracks: children("1", "2", "3") },
    });
  });

  it("returns the tracks that weren't there before, and waits for one", async () => {
    expect(await waitForNewTracks(new Set(["id 1"]), 5000)).toStrictEqual([
      "id 2",
      "id 3",
    ]);
    expect(lastWait().predicate()).toBe(true);
  });

  it("is not done while no track is new", async () => {
    expect(
      await waitForNewTracks(new Set(["id 1", "id 2", "id 3"]), 5000),
    ).toStrictEqual([]);
    expect(lastWait().predicate()).toBe(false);
  });

  it("waits for as long as it was told to", async () => {
    await waitForNewTracks(new Set(), 5000);

    const { pollingInterval, maxRetries } = lastWait().options;

    expect(pollingInterval * maxRetries).toBe(5000);
  });

  it("looks at least once, however short the wait", async () => {
    await waitForNewTracks(new Set(), 10);

    expect(lastWait().options.maxRetries).toBeGreaterThanOrEqual(1);
  });
});

describe("findConvertedParts", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockNonExistentObjects();
  });

  /**
   * Put a track in the Set, holding the given devices and arrangement clips.
   * @param opts - What the track holds
   * @param opts.devices - Ids of its devices
   * @param opts.clips - Arrangement clips as id and start time
   * @param opts.sessionClip - Whether slot 2 of the track holds a clip
   */
  function setUpTrack(opts: {
    devices?: string[];
    clips?: Array<[string, number]>;
    sessionClip?: boolean;
  }): void {
    const { devices = [], clips = [], sessionClip = false } = opts;

    registerMockObject("trk", {
      path: livePath.track(1),
      type: "Track",
      properties: {
        devices: children(...devices),
        arrangement_clips: children(...clips.map(([id]) => id)),
      },
    });

    for (const device of devices) {
      registerMockObject(device, {
        path: livePath.track(1).device(0),
        type: "Device",
      });
    }

    for (const [index, [id, start]] of clips.entries()) {
      registerMockObject(id, {
        path: livePath.track(1).arrangementClip(index),
        type: "Clip",
        properties: { start_time: start },
      });
    }

    if (sessionClip) {
      registerMockObject("sess", {
        path: livePath.track(1).clipSlot(2).clip(),
        type: "Clip",
      });
    }
  }

  it("finds the clip in the source's slot and the first device", async () => {
    setUpTrack({ devices: ["dev"], sessionClip: true });

    const parts = await findConvertedParts("trk", {
      kind: "session",
      slot: 2,
    });

    expect(parts.clip?.id).toBe("sess");
    expect(parts.instrument?.id).toBe("dev");
  });

  it("finds the clip that starts where the source did, not an earlier one", async () => {
    setUpTrack({
      devices: ["dev"],
      clips: [
        ["early", 0],
        ["right", 4],
        ["late", 8],
      ],
    });

    const parts = await findConvertedParts("trk", {
      kind: "arrangement",
      startTime: 4,
    });

    expect(parts.clip?.id).toBe("right");
  });

  it("reports no clip when none starts there, or the track has no index", async () => {
    setUpTrack({ devices: ["dev"], clips: [["early", 0]] });

    const arrangement = await findConvertedParts("trk", {
      kind: "arrangement",
      startTime: 4,
    });

    expect(arrangement.clip).toBeNull();

    mockNonExistentObjects();
    registerMockObject("trk", {
      path: "unplaced",
      type: "Track",
      properties: { devices: children("dev") },
    });
    registerMockObject("dev", { path: "unplaced device", type: "Device" });

    const session = await findConvertedParts("trk", {
      kind: "session",
      slot: 2,
    });

    expect(session.clip).toBeNull();
  });

  it("finds no clip at an arrangement start when the track has no index", async () => {
    registerMockObject("trk", {
      path: "unplaced",
      type: "Track",
      properties: { arrangement_clips: children("c") },
    });
    registerMockObject("c", {
      path: "unplaced arrangement_clips 0",
      type: "Clip",
      properties: { start_time: 4 },
    });

    const parts = await findConvertedParts("trk", {
      kind: "arrangement",
      startTime: 4,
    });

    expect(parts.clip).toBeNull();
  });

  it.each([
    [0.0005, true],
    [0.001, false],
  ])(
    "a clip starting %s beats off the source's start counts as the same start: %s",
    async (offset, found) => {
      setUpTrack({ devices: ["dev"], clips: [["c", offset]] });

      const parts = await findConvertedParts("trk", {
        kind: "arrangement",
        startTime: 0,
      });

      expect(parts.clip?.id).toBe(found ? "c" : undefined);
    },
  );

  /**
   * Whether the wait would be over, for a track holding what is given.
   * @param opts - What the track holds
   * @returns The wait's condition, and its options
   */
  async function waitFor(opts: Parameters<typeof setUpTrack>[0]) {
    setUpTrack(opts);
    await findConvertedParts("trk", { kind: "session", slot: 2 });

    return lastWait();
  }

  it("is done waiting once both the clip and the instrument are there", async () => {
    const { predicate, options } = await waitFor({
      devices: ["dev"],
      sessionClip: true,
    });

    expect(predicate()).toBe(true);
    expect(options).toStrictEqual({ pollingInterval: 100, maxRetries: 10 });
  });

  it("keeps waiting for a clip that isn't there yet", async () => {
    const { predicate } = await waitFor({ devices: ["dev"] });

    expect(predicate()).toBe(false);
  });

  it("keeps waiting for an instrument that isn't there yet", async () => {
    const { predicate } = await waitFor({ sessionClip: true });

    expect(predicate()).toBe(false);
  });
});
