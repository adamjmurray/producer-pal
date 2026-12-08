// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { SAME_TIME_EPSILON } from "#src/shared/config.ts";
import {
  type RegisteredMockObject,
  registerMockObject,
} from "#src/test/mocks/mock-registry.ts";
import { restoreTransport } from "../locator-transport.ts";

/**
 * A stopped live_set holding these positions, which a write moves.
 * @param playhead - Where the playhead is
 * @param startTime - Where the start marker is
 * @returns The live_set mock
 */
function stoppedSetAt(
  playhead: number,
  startTime: number,
): RegisteredMockObject {
  return registerMockObject("live_set_id", {
    path: "live_set",
    properties: {
      is_playing: 0,
      current_song_time: playhead,
      start_time: startTime,
    },
  });
}

/**
 * @param liveSet - The live_set mock
 * @param property - The property written
 * @returns The values written to it, in order
 */
function writesTo(liveSet: RegisteredMockObject, property: string): unknown[] {
  return liveSet.set.mock.calls
    .filter(([name]) => name === property)
    .map(([, value]) => value);
}

describe("restoreTransport positions", () => {
  it("leaves a playhead that is already back alone, wherever the song is", async () => {
    const liveSet = stoppedSetAt(8, 6);

    await restoreTransport({ playhead: 8, startTime: 6 });

    expect(liveSet.set).not.toHaveBeenCalled();
  });

  it("puts back a playhead that is a whole epsilon off", async () => {
    const liveSet = stoppedSetAt(SAME_TIME_EPSILON, 0);

    await restoreTransport({ playhead: 0, startTime: 0 });

    expect(writesTo(liveSet, "current_song_time")).toStrictEqual([0]);
  });

  it("puts back a start marker that is a whole epsilon off", async () => {
    const liveSet = stoppedSetAt(0, SAME_TIME_EPSILON);

    await restoreTransport({ playhead: 0, startTime: 0 });

    expect(writesTo(liveSet, "start_time")).toStrictEqual([0]);
  });

  it("leaves a start marker alone when it is within an epsilon", async () => {
    const liveSet = stoppedSetAt(0, SAME_TIME_EPSILON / 2);

    await restoreTransport({ playhead: 0, startTime: 0 });

    expect(writesTo(liveSet, "start_time")).toStrictEqual([]);
  });
});
