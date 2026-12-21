// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// record-audio.mjs reads two refusals by their wording. These run the real
// ppal-playback code, so a rewording fails here instead of in a user's run.

import { describe, expect, it } from "vitest";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import { registerMockObject } from "#src/test/mocks/mock-registry.ts";
import { playback } from "#src/tools/session/playback.ts";
import {
  startPositionFrom,
  wouldLoopBack,
} from "../../../examples/skills/ableton-record-audio/record-audio.mjs";

/**
 * @param properties - live_set properties beyond a stopped 4/4 Set
 */
function liveSet(properties: Record<string, unknown>): void {
  registerMockObject("live_set", {
    path: livePath.liveSet,
    properties: {
      signature_numerator: 4,
      signature_denominator: 4,
      is_playing: 0,
      count_in_duration: 0,
      loop: 0,
      loop_start: 0,
      loop_length: 4,
      ...properties,
    },
  });
}

/**
 * @param args - ppal-playback args
 * @returns The message it was refused with
 */
function refusal(args: Parameters<typeof playback>[0]): string {
  try {
    playback(args);
  } catch (error) {
    return (error as Error).message;
  }

  throw new Error("expected ppal-playback to refuse");
}

describe("record-audio reads ppal-playback's refusals", () => {
  it.each([
    [0, "1|1"],
    [10, "3|3"],
  ])("finds the start position at %d beats", (beats, position) => {
    liveSet({ start_time: beats });

    const message = refusal({ action: "play-arrangement", endTime: "1|1" });

    expect(startPositionFrom(message)).toBe(position);
  });

  it("knows the loop would wrap before the end", () => {
    liveSet({ start_time: 0, loop: 1, loop_length: 8 });

    const message = refusal({
      action: "play-arrangement",
      startTime: "1|1",
      endTime: "5|1",
      record: true,
    });

    expect(wouldLoopBack(message)).toBe(true);
  });
});
