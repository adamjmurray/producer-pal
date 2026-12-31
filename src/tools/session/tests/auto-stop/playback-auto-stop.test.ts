// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it, vi } from "vitest";
import * as maxConsole from "#src/shared/max/v8-max-console.ts";
import { clearAutoStop } from "#src/tools/session/helpers/playback/auto-stop/auto-stop.ts";
import { playback } from "#src/tools/session/playback.ts";
import { setupTransport } from "./auto-stop-test-helpers.ts";

const PLAY = "play-arrangement";
const WAIT = "wait-for-stop" as const;

/**
 * @param result - A playback result
 * @param result.playing - Whether the transport plays
 * @param result.autoStop - How the stop stands
 * @returns The two fields the stop decides
 */
function said({
  playing,
  autoStop,
}: {
  playing?: boolean;
  autoStop?: string;
}): { playing?: boolean; autoStop?: string } {
  return { playing, autoStop };
}

/**
 * Expect the transport to have stopped within 80 ms before the end (120 BPM),
 * and never past it.
 * @param world - The transport
 * @param endBeats - The end
 */
function expectStopJustBefore(
  world: ReturnType<typeof setupTransport>,
  endBeats: number,
): void {
  expect(world.songTime()).toBeLessThanOrEqual(endBeats);
  expect(world.songTime()).toBeGreaterThan(endBeats - 0.16);
}

/** Let a watch that is still running finish: it never leaves the microtask queue. */
const settle = (): Promise<void> => Promise.resolve();

afterEach(async () => {
  clearAutoStop();
  await settle();
  vi.unstubAllGlobals();
});

describe("playback - stop at endTime", () => {
  it("stops the transport at endTime and says so", async () => {
    const world = setupTransport();

    const result = await playback({
      action: PLAY,
      startTime: "1|1",
      endTime: "5|1",
    });

    expect(said(result)).toStrictEqual({
      playing: false,
      autoStop: "stopped at 5|1",
    });
    expect(world.liveSet.call).toHaveBeenCalledWith("stop_playing");
    expectStopJustBefore(world, 16);
  });

  // Off the beat, so the end falls at different points between two steps.
  it.each(["1|1", "1|1.03", "1|1.06", "1|1.09"])(
    "never plays past the end on a playhead that moves in steps, from %s",
    async (startTime) => {
      const world = setupTransport({ playheadStepMs: 60 });

      await playback({ action: PLAY, startTime, endTime: "5|1" });

      expectStopJustBefore(world, 16);
    },
  );

  it("doesn't guess past a playhead that stopped moving", async () => {
    const world = setupTransport({ playheadStepMs: 2000 });

    await playback({ action: PLAY, startTime: "1|1", endTime: "5|1" });

    // Read as 12 for the whole last step, which is nowhere near the end.
    expect(world.songTime()).toBeGreaterThanOrEqual(16);
  });

  it("lets a recording reach the end, so the take isn't cut short", async () => {
    const world = setupTransport({ playheadStepMs: 60, recording: true });

    await playback({
      action: PLAY,
      startTime: "1|1",
      endTime: "5|1",
      record: true,
    });

    expect(world.songTime()).toBeGreaterThanOrEqual(16);
    expect(world.songTime()).toBeLessThan(16.2);
  });

  it("plays from the start position Live has when the call names none", async () => {
    const world = setupTransport({ startTime: 8 });

    const result = await playback({ action: PLAY, endTime: "4|1" });

    expect(result.autoStop).toBe("stopped at 4|1");
    expectStopJustBefore(world, 12);
  });

  it("ignores the old playhead Live answers with right after a restart", async () => {
    // Already playing past the end: for a moment after start_playing Live still
    // reports that position, which must not count as having reached the end.
    const world = setupTransport({
      playing: true,
      songTime: 100,
      startLagMs: 75,
    });

    const result = await playback({
      action: PLAY,
      startTime: "1|1",
      endTime: "5|1",
    });

    expect(result.autoStop).toBe("stopped at 5|1");
    expectStopJustBefore(world, 16);
  });

  it("waits out a transport that reads as stopped right after starting", async () => {
    setupTransport({ startLagMs: 400 });

    const result = await playback({
      action: PLAY,
      startTime: "1|1",
      endTime: "3|1",
    });

    expect(result.autoStop).toBe("stopped at 3|1");
  });

  it("leaves the start position alone when stopping didn't move it", async () => {
    const world = setupTransport();

    await playback({ action: PLAY, endTime: "3|1" });

    expect(world.liveSet.set).not.toHaveBeenCalledWith(
      "start_time",
      expect.anything(),
    );
  });

  it("puts the start position back when stopping moved it", async () => {
    const world = setupTransport({ startTime: 4, startTimeAfterStop: 0 });

    await playback({ action: PLAY, endTime: "5|1" });

    expect(world.liveSet.set).toHaveBeenCalledWith("start_time", 4);
  });
});

describe("playback - holding for the stop", () => {
  it("answers still playing once the hold runs out, and stops later anyway", async () => {
    // 20 bars at 120 BPM is 40 s: more than one call holds.
    const world = setupTransport();
    const startedAt = world.now();

    const result = await playback({
      action: PLAY,
      startTime: "1|1",
      endTime: "21|1",
    });

    expect(world.now() - startedAt).toBeGreaterThanOrEqual(30_000);
    expect(said(result)).toStrictEqual({
      playing: true,
      autoStop: expect.stringMatching(
        /^playing, about (9|10)s left; wait-for-stop/,
      ),
    });
    expect(world.liveSet.call).not.toHaveBeenCalledWith("stop_playing");

    const waited = await playback({ action: WAIT });

    expect(waited).toStrictEqual({
      playing: false,
      autoStop: "stopped at 21|1",
    });
    expect(world.liveSet.call).toHaveBeenCalledWith("stop_playing");
  });

  it("holds only as long as the request's deadline allows", async () => {
    const world = setupTransport();
    const startedAt = world.now();

    const result = await playback(
      { action: PLAY, startTime: "1|1", endTime: "9|1" },
      { deadline: startedAt + 7000 },
    );

    // 5 s of the 7 are kept back, so it holds 2 s of a 16 s section.
    expect(world.now() - startedAt).toBeLessThan(2500);
    expect(result.autoStop).toMatch(/^playing, about 14s left/);
  });

  it("answers at once when the deadline leaves no time to hold", async () => {
    const world = setupTransport();

    const result = playback(
      { action: PLAY, startTime: "1|1", endTime: "9|1" },
      { deadline: world.now() + 1000 },
    );

    expect(result).not.toBeInstanceOf(Promise);
    expect(said(await result)).toStrictEqual({
      playing: true,
      autoStop: expect.stringMatching(/^playing, about 16s left/),
    });
  });

  it("says the same again once the stop has landed", async () => {
    setupTransport();

    await playback({ action: PLAY, endTime: "2|1" });

    expect(await playback({ action: WAIT })).toStrictEqual({
      playing: false,
      autoStop: "stopped at 2|1",
    });
  });

  it("says no stop is armed when none is, with the transport state", async () => {
    setupTransport({ playing: true });

    expect(await playback({ action: WAIT })).toStrictEqual({
      playing: true,
      autoStop: "no stop armed",
    });
  });
});

describe("playback - a stop that doesn't land", () => {
  it("says where the transport was stopped early", async () => {
    const world = setupTransport();

    world.onTick(() => {
      if (world.songTime() >= 6) {
        world.userStops();
      }
    });

    const result = await playback({
      action: PLAY,
      startTime: "1|1",
      endTime: "9|1",
    });

    expect(said(result)).toStrictEqual({
      playing: false,
      autoStop: "stopped early at 2|3",
    });
    expect(world.liveSet.call).not.toHaveBeenCalledWith("stop_playing");
  });

  it("gives up on a transport that never starts", async () => {
    setupTransport({ neverStarts: true, songTime: 4 });

    const result = await playback({
      action: PLAY,
      startTime: "1|1",
      endTime: "9|1",
    });

    expect(said(result)).toStrictEqual({
      playing: false,
      autoStop: "stopped early at 2|1",
    });
  });

  it("cancels when the playhead is moved back, leaving the transport playing", async () => {
    const world = setupTransport();
    let moved = false;

    world.onTick(() => {
      if (!moved && world.songTime() >= 8) {
        moved = true;
        world.moveTo(2);
      }
    });

    const result = await playback({
      action: PLAY,
      startTime: "1|1",
      endTime: "9|1",
    });

    expect(said(result)).toStrictEqual({
      playing: true,
      autoStop: "cancelled: the playhead was moved back to 1|3",
    });
    expect(world.liveSet.call).not.toHaveBeenCalledWith("stop_playing");

    // Asked again once the user has stopped it.
    world.userStops();

    expect(await playback({ action: WAIT })).toStrictEqual({
      playing: false,
      autoStop: "cancelled: the playhead was moved back to 1|3",
    });
  });

  it("says so when another playback call drops the stop mid-hold", async () => {
    const world = setupTransport();

    world.onTick(() => {
      if (world.songTime() >= 4) {
        clearAutoStop();
      }
    });

    const result = await playback({
      action: PLAY,
      startTime: "1|1",
      endTime: "9|1",
    });

    expect(said(result)).toStrictEqual({
      playing: true,
      autoStop: "cancelled by another playback call",
    });
  });

  it.each([
    ["a play", undefined],
    ["wait-for-stop", 0],
  ])("tells %s of a stop dropped by an error", async (_name, holdMs) => {
    const world = setupTransport();
    const maxError = vi.spyOn(maxConsole, "maxError").mockReturnValue();

    let broke = false;

    world.onTick(() => {
      if (!broke && world.songTime() >= 4) {
        broke = true;
        world.breakPlayhead();
      }
    });

    const played = await playback(
      { action: PLAY, startTime: "1|1", endTime: "9|1" },
      { deadline: holdMs == null ? null : world.now() + holdMs },
    );
    const result = holdMs == null ? played : await playback({ action: WAIT });

    expect(maxError).toHaveBeenCalledWith(
      "Producer Pal couldn't stop playback: playhead unreadable",
    );

    const failed = {
      playing: true,
      autoStop: "cancelled by an error in Producer Pal",
    };

    expect(said(result)).toStrictEqual(failed);
    expect(await playback({ action: WAIT })).toStrictEqual(failed);
  });
});

describe("playback - what replaces an armed stop", () => {
  /**
   * Start a 16 s section with no time to hold, so the stop is still armed.
   * @returns The world
   */
  function armed(): ReturnType<typeof setupTransport> {
    const world = setupTransport();

    void playback(
      { action: PLAY, startTime: "1|1", endTime: "9|1" },
      { deadline: world.now() },
    );

    return world;
  }

  it("drops it on stop", async () => {
    const world = armed();

    void playback({ action: "stop" });

    expect(await playback({ action: WAIT })).toStrictEqual({
      playing: false,
      autoStop: "no stop armed",
    });
    // Once, by the stop action: the watch never fires.
    expect(
      world.liveSet.call.mock.calls.filter(([name]) => name === "stop_playing"),
    ).toHaveLength(1);
  });

  it("drops it on a play-arrangement with no endTime", async () => {
    const world = armed();

    playback({ action: PLAY });

    expect(await playback({ action: WAIT })).toStrictEqual({
      playing: true,
      autoStop: "no stop armed",
    });
    expect(world.liveSet.call).not.toHaveBeenCalledWith("stop_playing");
  });

  it("replaces it with a new endTime", async () => {
    armed();

    const result = await playback({
      action: PLAY,
      startTime: "1|1",
      endTime: "2|1",
    });

    expect(result.autoStop).toBe("stopped at 2|1");
  });

  it("keeps it through an action that leaves the transport running", async () => {
    armed();

    playback({ action: "update-arrangement", startTime: "5|1" });

    expect(await playback({ action: WAIT })).toStrictEqual({
      playing: false,
      autoStop: "stopped at 9|1",
    });
  });

  it("forgets how the last stop ended once another action runs", async () => {
    setupTransport();

    await playback({ action: PLAY, endTime: "2|1" });
    playback({ action: "update-arrangement", startTime: "5|1" });

    expect(await playback({ action: WAIT })).toStrictEqual({
      playing: false,
      autoStop: "no stop armed",
    });
  });
});

describe("playback - endTime refusals", () => {
  it("refuses an endTime that isn't after the start position", () => {
    const world = setupTransport();

    expect(() =>
      playback({ action: PLAY, startTime: "5|1", endTime: "5|1" }),
    ).toThrow("endTime 5|1 is not after the start position 5|1");
    expect(world.liveSet.call).not.toHaveBeenCalledWith("start_playing");
  });

  it("refuses an endTime the loop Live has on would wrap before", () => {
    setupTransport({ loop: true, loopStart: 0, loopLength: 8 });

    expect(() => playback({ action: PLAY, endTime: "3|1" })).toThrow(
      "endTime 3|1 is not before the loop end 3|1, so playback would loop back before stopping; send loop:false",
    );
  });

  it("refuses an endTime the loop the call sets would wrap before", () => {
    setupTransport();

    expect(() =>
      playback({
        action: PLAY,
        startTime: "1|1",
        endTime: "9|1",
        loopStart: "1|1",
        loopEnd: "5|1",
      }),
    ).toThrow("endTime 9|1 is not before the loop end 5|1");
  });

  it("takes an endTime inside the loop", async () => {
    setupTransport({ loop: true, loopStart: 0, loopLength: 16 });

    const result = await playback({ action: PLAY, endTime: "3|1" });

    expect(result.autoStop).toBe("stopped at 3|1");
  });

  it("takes an endTime past a loop the call turns off", async () => {
    setupTransport({ loop: true, loopStart: 0, loopLength: 8 });

    const result = await playback({
      action: PLAY,
      endTime: "9|1",
      loop: false,
    });

    expect(result.autoStop).toBe("stopped at 9|1");
  });

  it("takes an endTime past a loop that playback starts beyond", async () => {
    setupTransport({ loop: true, loopStart: 0, loopLength: 8 });

    const result = await playback({
      action: PLAY,
      startTime: "5|1",
      endTime: "9|1",
    });

    expect(result.autoStop).toBe("stopped at 9|1");
  });

  it("goes by the loop Live has when the call's own loop is refused", async () => {
    // An inverted loop is refused whole and written nowhere, so it can't wrap
    // the playhead: the loop stays off.
    setupTransport();

    const result = await playback({
      action: PLAY,
      startTime: "1|1",
      endTime: "9|1",
      loopStart: "5|1",
      loopEnd: "3|1",
    });

    expect(result.autoStop).toBe("stopped at 9|1");
  });

  it("refuses endTime on another action", () => {
    setupTransport();

    expect(() => playback({ action: "stop", endTime: "5|1" })).toThrow(
      'endTime is only for action "play-arrangement"',
    );
  });
});
