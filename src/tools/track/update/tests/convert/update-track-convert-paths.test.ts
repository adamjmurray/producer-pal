// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// Each conversion adds a track right after its source, which shifts every
// track after it, so an entry written earlier names its track by where it sits
// when the call ends. The Set here really moves: each conversion re-registers
// the tracks at their new places.

import { beforeEach, describe, expect, it, vi } from "vitest";
import { requestNode } from "#src/live-api-adapter/protocols/node-request-v8-protocol.ts";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import { children } from "#src/test/mocks/mock-live-api.ts";
import {
  clearMockRegistry,
  deleteMockObject,
  mockNonExistentObjects,
  registerMockObject,
} from "#src/test/mocks/mock-registry.ts";
import {
  LIVE_FAILURE,
  failOnSet,
} from "#src/tools/shared/tests/write-conformance/write-conformance-fixtures.ts";
import { updateTrack } from "../../update-track.ts";
import "#src/live-api-adapter/live-api-extensions.ts";

vi.mock(
  import("#src/live-api-adapter/protocols/node-request-v8-protocol.ts"),
  () => ({
    requestNode: vi.fn(),
    handleNodeResponse: vi.fn(),
  }),
);

/** The tracks' ids in Live's order; the track at an index is its path. */
let order: string[];

/** The one take lane a track has, by the track's id. */
let lanes: Map<string, string>;

/** Put every track in the Set, and its take lane, at the place it holds now. */
function place(): void {
  for (const [index, id] of order.entries()) {
    const laneId = lanes.get(id);

    registerMockObject(id, {
      path: livePath.track(index),
      properties: {
        name: id,
        ...(laneId == null ? {} : { take_lanes: children(laneId) }),
      },
    });

    if (laneId != null) {
      registerMockObject(laneId, {
        path: livePath.track(index).takeLane(0),
        properties: { name: "Lane" },
      });
    }
  }
}

/**
 * Live deletes a track, and its take lane with it.
 * @param id - The track's id
 */
function goneFromLive(id: string): void {
  deleteMockObject(id);

  const laneId = lanes.get(id);

  if (laneId != null) {
    deleteMockObject(laneId);
  }
}

/**
 * How Live answers a conversion: a new track right after the source, and the
 * source gone when it had no clips.
 * @param sourceRemoved - Whether the source is deleted
 * @returns The route's answer
 */
function liveConverts(sourceRemoved: boolean): typeof requestNode {
  return (async (_route: string, args: { track: string }) => {
    const at = Number(args.track.slice(1));
    const source = order[at] as string;

    order.splice(at + 1, 0, `kit-${source}`);

    if (sourceRemoved) {
      order.splice(at, 1);
      goneFromLive(source);
    }

    place();

    return {
      success: true,
      result: {
        available: true,
        result: {
          track_index: sourceRemoved ? at : at + 1,
          source_removed: sourceRemoved,
        },
      },
    };
  }) as unknown as typeof requestNode;
}

/**
 * Queue Live's answers to the next conversions.
 * @param removed - Per conversion, in call order: whether the source is deleted
 */
function converting(...removed: boolean[]): void {
  for (const sourceRemoved of removed) {
    vi.mocked(requestNode).mockImplementationOnce(liveConverts(sourceRemoved));
  }
}

describe("updateTrack - convert, paths after the call", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    clearMockRegistry();
    order = ["a", "b", "c", "d"];
    lanes = new Map();
    place();
  });

  it("names each track and its new track where they sit at the end, targets in descending order", async () => {
    converting(false, false);

    expect(
      await updateTrack({ ids: "d,a", convert: "drum-rack" }),
    ).toStrictEqual([
      {
        id: "d",
        path: "t4",
        converted: { track: { id: "kit-d", path: "t5", name: "kit-d" } },
      },
      {
        id: "a",
        path: "t0",
        converted: { track: { id: "kit-a", path: "t1", name: "kit-a" } },
      },
    ]);
    expect(order).toStrictEqual(["a", "kit-a", "b", "c", "d", "kit-d"]);
  });

  it("does the same by path", async () => {
    converting(false, false);

    expect(
      await updateTrack({ paths: "t3,t0", convert: "drum-rack" }),
    ).toStrictEqual([
      expect.objectContaining({ id: "d", path: "t4" }),
      expect.objectContaining({ id: "a", path: "t0" }),
    ]);
  });

  it("handles sources that Live removed beside ones it kept", async () => {
    converting(false, true, false);

    expect(
      await updateTrack({ ids: "d,b,a", convert: "drum-rack" }),
    ).toStrictEqual([
      {
        id: "d",
        path: "t4",
        converted: { track: { id: "kit-d", path: "t5", name: "kit-d" } },
      },
      {
        id: "b",
        converted: {
          track: { id: "kit-b", path: "t2", name: "kit-b" },
          sourceRemoved: true,
        },
        detail: expect.stringContaining("Live removed it"),
      },
      {
        id: "a",
        path: "t0",
        converted: { track: { id: "kit-a", path: "t1", name: "kit-a" } },
      },
    ]);
  });

  it("moves the new track of an earlier removed source too", async () => {
    converting(true, false);

    // b is deleted and replaced at t1; converting a then pushes it to t2.
    expect(
      await updateTrack({ ids: "b,a", convert: "drum-rack" }),
    ).toStrictEqual([
      expect.objectContaining({
        converted: expect.objectContaining({
          track: expect.objectContaining({ id: "kit-b", path: "t2" }),
        }),
      }),
      expect.objectContaining({ id: "a", path: "t0" }),
    ]);
  });

  it("names a track the call didn't convert where it sits at the end", async () => {
    // c holds the Producer Pal device, so it is refused and stays put at t2
    // until the conversion of a pushes it to t3.
    registerMockObject("this_device", {
      path: `${livePath.track(2)} devices 0`,
    });
    converting(false);

    expect(
      await updateTrack({
        ids: "c,a",
        name: "Kit",
        convert: "drum-rack",
      }),
    ).toStrictEqual([
      {
        id: "c",
        path: "t3",
        detail: "not converted: the track holds the Producer Pal device",
      },
      {
        id: "a",
        path: "t0",
        converted: { track: { id: "kit-a", path: "t1", name: "kit-a" } },
      },
    ]);
  });

  it("says where a skipped path's track went when a conversion moved it", async () => {
    failOnSet(
      registerMockObject("c", {
        path: livePath.track(2),
        properties: { name: "c" },
      }),
    );
    converting(false);

    // c's write throws before anything lands, so its entry is a skip at "t2".
    // Converting a puts a new track at t1, which pushes c to t3.
    expect(
      await updateTrack({ paths: "t2,t0", name: "X", convert: "drum-rack" }),
    ).toStrictEqual([
      {
        path: "t2",
        ok: false,
        detail: `${LIVE_FAILURE}; that track is now t3 (id c)`,
      },
      expect.objectContaining({ id: "a", path: "t0" }),
    ]);
  });

  it("says when a skipped path now names a track that wasn't there at the start", async () => {
    mockNonExistentObjects();
    converting(false);

    // Only t0-t3 exist at the start; converting a makes a fifth.
    expect(
      await updateTrack({ paths: "t0,t4", convert: "drum-rack" }),
    ).toStrictEqual([
      expect.objectContaining({ id: "a", path: "t0" }),
      {
        path: "t4",
        ok: false,
        detail: expect.stringMatching(
          /; nothing was there when the call began$/,
        ),
      },
    ]);
  });

  it("names a written take lane where its track sits at the end", async () => {
    lanes.set("c", "lane-c");
    place();
    converting(false);

    // The lane on t2 is written first; converting a then pushes c to t3.
    expect(
      await updateTrack({ paths: "t2/l0,t0", name: "X", convert: "drum-rack" }),
    ).toStrictEqual([
      expect.objectContaining({ id: "lane-c", path: "t3/l0" }),
      expect.objectContaining({ id: "a", path: "t0" }),
    ]);
  });

  it("drops the path of a take lane whose track a later conversion removed", async () => {
    lanes.set("a", "lane-a");
    place();
    converting(true);

    const [lane, track] = (await updateTrack({
      paths: "t0/l0,t0",
      name: "X",
      convert: "drum-rack",
    })) as unknown as Array<Record<string, unknown>>;

    expect(lane).toStrictEqual(expect.objectContaining({ id: "lane-a" }));
    expect(lane).not.toHaveProperty("path");
    expect(track).toStrictEqual(
      expect.objectContaining({
        converted: expect.objectContaining({ sourceRemoved: true }),
      }),
    );
  });

  it("drops the path when the answer is lost but Live converted and removed the source", async () => {
    vi.mocked(requestNode).mockImplementationOnce((async () => {
      order.splice(0, 1, "kit-a");
      goneFromLive("a");
      place();

      throw new Error("channel closed");
    }) as unknown as typeof requestNode);

    const entry = (await updateTrack({
      id: "a",
      convert: "drum-rack",
    })) as unknown as Record<string, unknown>;

    expect(entry).toStrictEqual(
      expect.objectContaining({
        id: "a",
        detail: expect.stringContaining("may have converted"),
      }),
    );
    expect(entry).not.toHaveProperty("path");
  });
});
