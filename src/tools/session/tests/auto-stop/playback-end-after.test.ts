// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it, vi } from "vitest";
import { clearAutoStop } from "#src/tools/session/helpers/playback/auto-stop/auto-stop.ts";
import { playback } from "#src/tools/session/playback.ts";
import { setupTransport } from "./auto-stop-test-helpers.ts";

const PLAY = "play-arrangement";
const WAIT = "wait-for-stop" as const;

/** Let a watch that is still running finish: it never leaves the microtask queue. */
const settle = (): Promise<void> => Promise.resolve();

type World = ReturnType<typeof setupTransport>;

/**
 * @param world - The transport
 * @returns How many times the transport was stopped
 */
function stops(world: World): number {
  return world.liveSet.call.mock.calls.filter(
    ([name]) => name === "stop_playing",
  ).length;
}

afterEach(async () => {
  clearAutoStop();
  await settle();
  vi.unstubAllGlobals();
});

/**
 * Run a hook once, on the first wait tick where the playhead has reached a
 * point.
 * @param world - The transport
 * @param beats - Where the playhead has to be
 * @param act - What to do there
 */
function onceAt(world: World, beats: number, act: () => void): void {
  let done = false;

  world.onTick(() => {
    if (!done && world.songTime() >= beats) {
      done = true;
      act();
    }
  });
}

/**
 * Play the arrangement from a start position for a length.
 * @param world - The transport
 * @param startTime - Where to start
 * @param endAfter - How long to play
 * @returns The autoStop line, and how long the call held in ms
 */
async function playFor(
  world: World,
  startTime: string,
  endAfter: string,
): Promise<{ autoStop?: string; ms: number }> {
  const startedAt = world.now();
  const { autoStop } = await playback({ action: PLAY, startTime, endAfter });

  return { autoStop, ms: world.now() - startedAt };
}

describe("playback - play-arrangement with endAfter", () => {
  it("stops once the length has played", async () => {
    const world = setupTransport();

    const result = await playback({
      action: PLAY,
      startTime: "1|1",
      endAfter: "2bar",
    });

    expect(result).toStrictEqual(
      expect.objectContaining({
        playing: false,
        autoStop: "stopped after 2bar",
      }),
    );
    // Counted from where the transport started, not from the first reading
    expect(world.songTime()).toBeGreaterThanOrEqual(8);
    expect(world.songTime()).toBeLessThan(8.2);
  });

  // 120 BPM: a bar is 2 s. Within a poll or two of the length, so a wrap that
  // counted nothing (one poll lost per pass) or a missed pass would show.
  it.each([
    ["across loop wraps: a 2-bar loop four times", 8, 0, "8bar", 16_000],
    [
      "the passes of a 1-bar loop a late reading missed",
      4,
      5000,
      "8bar",
      16_000,
    ],
    ["a late reading with the loop off", 0, 3000, "4bar", 8000],
  ])("counts %s", async (_, loopLength, stallMs, endAfter, lengthMs) => {
    const world = setupTransport({
      loop: loopLength > 0,
      loopStart: 0,
      loopLength,
    });

    if (stallMs > 0) {
      onceAt(world, 1, () => world.stall(stallMs));
    }

    const { autoStop, ms } = await playFor(world, "1|1", endAfter);

    expect(autoStop).toBe(`stopped after ${endAfter}`);
    expect(ms).toBeGreaterThanOrEqual(lengthMs);
    expect(ms).toBeLessThan(lengthMs + 50);
    expect(stops(world)).toBe(1);
  });

  it("counts a loop the call turns on", async () => {
    const world = setupTransport();

    const result = await playback({
      action: PLAY,
      startTime: "1|1",
      loopStart: "1|1",
      loopEnd: "2|1",
      endAfter: "3bar",
    });

    expect(result.autoStop).toBe("stopped after 3bar");
    expect(world.songTime()).toBeLessThan(4);
  });

  it.each([
    // [what, loop, start, jump from, jump to, endAfter, where it stops]
    ["back", null, "1|1", 4, 0, "2bar", 4],
    ["back to before the loop", [8, 8], "3|1", 10, 0, "3bar", 10],
    ["back a little inside the loop", [0, 16], "1|1", 6, 4, "2bar", 6],
    ["back past a loop it plays beyond", [0, 8], "5|1", 20, 18, "2bar", 22],
    ["forward", null, "1|1", 4, 100, "2bar", 104],
  ] as const)(
    "counts nothing for a jump %s, and plays on",
    async (_, loop, startTime, from, to, endAfter, stopsAt) => {
      const world = setupTransport(
        loop == null
          ? {}
          : { loop: true, loopStart: loop[0], loopLength: loop[1] },
      );

      onceAt(world, from, () => world.moveTo(to));

      const { autoStop } = await playFor(world, startTime, endAfter);

      expect(autoStop).toBe(`stopped after ${endAfter}`);
      expect(world.songTime()).toBeGreaterThanOrEqual(stopsAt - 0.1);
      expect(world.songTime()).toBeLessThan(stopsAt + 0.3);
    },
  );

  it("ignores the old playhead Live answers with right after a restart", async () => {
    const world = setupTransport({
      playing: true,
      songTime: 100,
      startLagMs: 75,
    });

    const { autoStop } = await playFor(world, "1|1", "1bar");

    expect(autoStop).toBe("stopped after 1bar");
    expect(world.songTime()).toBeGreaterThanOrEqual(4);
    expect(world.songTime()).toBeLessThan(4.2);
  });

  it("says how much played when the transport stopped early", async () => {
    const world = setupTransport();

    world.onTick(() => {
      if (world.songTime() >= 6.5) {
        world.userStops();
      }
    });

    const result = await playback({
      action: PLAY,
      startTime: "1|1",
      endAfter: "4bar",
    });

    expect(result).toStrictEqual(
      expect.objectContaining({
        playing: false,
        autoStop: "stopped early after 1bar+n/2",
      }),
    );
    expect(stops(world)).toBe(0);
  });
});

describe("playback - holding for an endAfter stop", () => {
  it("answers still playing once the hold runs out, and stops later anyway", async () => {
    // 20 bars at 120 BPM is 40 s: more than one call holds.
    const world = setupTransport();

    const result = await playback({ action: PLAY, endAfter: "20bar" });

    expect(result).toStrictEqual(
      expect.objectContaining({
        playing: true,
        autoStop: expect.stringMatching(
          /^playing, about (9|10)s left; wait-for-stop/,
        ),
      }),
    );
    expect(stops(world)).toBe(0);

    expect(await playback({ action: WAIT })).toStrictEqual({
      playing: false,
      autoStop: "stopped after 20bar",
    });
    expect(stops(world)).toBe(1);
  });

  it("holds only as long as the request's deadline allows", async () => {
    const world = setupTransport();
    const startedAt = world.now();

    const result = await playback(
      { action: PLAY, endAfter: "8bar" },
      { deadline: startedAt + 7000 },
    );

    expect(world.now() - startedAt).toBeLessThan(2500);
    expect(result.autoStop).toMatch(/^playing, about 14s left/);
  });

  it("replaces an armed endTime stop", async () => {
    const world = setupTransport();

    void playback(
      { action: PLAY, startTime: "1|1", endTime: "9|1" },
      { deadline: world.now() },
    );

    const result = await playback({ action: PLAY, endAfter: "1bar" });

    expect(result.autoStop).toBe("stopped after 1bar");
    expect(world.songTime()).toBeLessThan(4.2);
  });
});

describe("playback - endAfter refusals", () => {
  it("refuses endAfter with endTime", () => {
    const world = setupTransport();

    expect(() =>
      playback({ action: PLAY, endTime: "5|1", endAfter: "1bar" }),
    ).toThrow("endTime and endAfter both stop playback. Drop one of them.");
    expect(world.liveSet.call).not.toHaveBeenCalledWith("start_playing");
  });

  it("refuses endAfter on an action that doesn't play", () => {
    setupTransport();

    expect(() => playback({ action: "stop", endAfter: "1bar" })).toThrow(
      "endAfter is only for",
    );
  });

  it.each([
    ["0bar", 'endAfter "0bar" must be longer than zero'],
    ["soon", "endAfter: "],
  ])("refuses endAfter %s before playing", (endAfter, message) => {
    const world = setupTransport();

    expect(() => playback({ action: PLAY, endAfter })).toThrow(message);
    expect(world.liveSet.call).not.toHaveBeenCalledWith("start_playing");
  });
});
