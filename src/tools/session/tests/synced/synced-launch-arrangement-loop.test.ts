// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it, vi } from "vitest";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import {
  awaitLaunchWindow,
  fireSynced,
  syncedLaunch,
} from "#src/tools/session/helpers/playback/synced-launch.ts";
import {
  setupSyncedWorld,
  type WorldOptions,
} from "./synced-launch-test-helpers.ts";

// Live latches a launch to the next line of the clip's grid in song time as of
// the fire, and starts it that many beats later, whatever wraps of the
// arrangement loop come between. So a grid lands on the reference's loop start
// when song time plus the beats to it is on the grid; a wrap moves that sum by
// the loop's length. The reference is an 8 bar (32 beat) loop at 108 BPM,
// started with the transport, so its playhead is the beats played.
const TEMPO = 108;
const FIRES = [
  { track: 1, scene: 0 },
  { track: 2, scene: 0 },
];
const STOP_FIRES = [{ track: 1, scene: 0 }];

afterEach(() => {
  vi.unstubAllGlobals();
});

/**
 * Plan, wait and fire t1/s0 the way a synced launch does.
 * @param world - Options for the world
 * @returns Handles on the world, and what the fire answered
 */
async function launchSynced(world: WorldOptions): Promise<{
  world: ReturnType<typeof setupSyncedWorld>;
  startsIn: number | null;
  /** The reference's playhead when the fire happened */
  playhead: number;
}> {
  const made = setupSyncedWorld({ tempo: TEMPO, fires: FIRES, ...world });
  const liveSet = LiveAPI.from(livePath.liveSet);
  const launch = syncedLaunch(liveSet, [1]);

  await awaitLaunchWindow(liveSet, launch);

  const playhead = LiveAPI.from(
    livePath.track(0).clipSlot(0).clip(),
  ).getProperty("playing_position") as number;
  const startsIn = fireSynced(
    liveSet,
    LiveAPI.from(livePath.track(1).clipSlot(0)),
    launch,
  );

  return { world: made, startsIn, playhead };
}

/**
 * @param playhead - A position of the 32 beat reference loop
 * @returns How far it is from the loop's start, in beats
 */
function offLoopStart(playhead: number): number {
  return Math.min(playhead, 32 - playhead);
}

describe("a synced launch with the arrangement loop on", () => {
  it("fires at once with the 8 bar grid when the loop is off", async () => {
    const { world, startsIn } = await launchSynced({
      songTime: 5.6,
      loops: [{ track: 0, length: 32, position: 5.6 }],
    });

    expect(world.log[0]).toBe("quant 2");
    expect(world.songTime()).toBe(5.6);
    // 26.4 beats
    expect(startsIn).toBe(14.7);
    expect(offLoopStart(world.playheadAtStart("t1/s0"))).toBeLessThan(0.01);
  });

  // Before any wrap the sum is on the 8 bar grid, with the start less than a
  // grid away: no wait, whatever the loop.
  it.each([
    ["16 beats", 16, 5.6],
    ["12 beats", 12, 5.5],
  ])(
    "fires at once when the loop is %s and has not wrapped",
    async (_name, length, songTime) => {
      const { world } = await launchSynced({
        songTime,
        loops: [{ track: 0, length: 32, position: songTime }],
        arrangementLoop: { length },
      });

      expect(world.log[0]).toBe("quant 2");
      expect(world.songTime()).toBe(songTime);
      expect(offLoopStart(world.playheadAtStart("t1/s0"))).toBeLessThan(0.01);
    },
  );

  // The playhead reads 14.63 and song time 2.63: one wrap behind it. The loop
  // start is 17.37 beats off and song time plus that, 20, is on the 1 bar grid
  // only. After the next wrap, 9.37 beats on, it is 8: on the 2 bar grid with
  // the start less than 8 beats off.
  it("waits for the next wrap, then fires with the grid that fits", async () => {
    const { world, startsIn } = await launchSynced({
      songTime: 2.63,
      loops: [{ track: 0, length: 32, position: 14.63 }],
      arrangementLoop: { length: 12 },
    });

    expect(world.log[0]).toBe("quant 4");
    expect(world.songTime()).toBeLessThan(0.1);
    expect(startsIn).toBeLessThanOrEqual(4.4);
    expect(offLoopStart(world.playheadAtStart("t1/s0"))).toBeLessThan(0.03);
  });

  // A poll can land exactly on the wrap: song time 0, the start 8 beats off, on
  // the 2 bar grid's line. The wait must go on, not end with no grid picked and
  // send the clip out plain. At 187.5 BPM a poll is 1/16 beat, so the wrap, 9.375
  // beats on, is hit exactly.
  it("goes on waiting when a poll lands exactly on the wrap, then syncs", async () => {
    const { world, startsIn } = await launchSynced({
      tempo: 187.5,
      songTime: 2.625,
      loops: [{ track: 0, length: 32, position: 14.625 }],
      arrangementLoop: { length: 12 },
    });

    expect(world.log[0]).toBe("quant 4");
    expect(startsIn).toBeGreaterThan(0);
    expect(offLoopStart(world.playheadAtStart("t1/s0"))).toBeLessThan(0.03);
    // Fired on the poll after the tie, not on it
    expect(world.songTime()).toBeCloseTo(0.0625, 5);
  });

  // 6 beat loop, playhead 6.3, song time 0.3. The sum is 26, then 20, 14 and 8
  // after each wrap: the 2 bar grid fits only after the third.
  it("waits through several wraps for a grid that fits", async () => {
    const { world } = await launchSynced({
      songTime: 0.3,
      loops: [{ track: 0, length: 32, position: 6.3 }],
      arrangementLoop: { length: 6 },
    });

    expect(world.log[0]).toBe("quant 4");
    expect(world.songTime()).toBeLessThan(0.1);
    expect(offLoopStart(world.playheadAtStart("t1/s0"))).toBeLessThan(0.03);
  });

  it("fires a second clip on the same start, with song time wrapped", async () => {
    const made = setupSyncedWorld({
      tempo: TEMPO,
      songTime: 2.63,
      loops: [{ track: 0, length: 32, position: 14.63 }],
      arrangementLoop: { length: 12 },
      fires: FIRES,
      driftPerFire: 0.05,
    });
    const liveSet = LiveAPI.from(livePath.liveSet);
    const launch = syncedLaunch(liveSet, [1, 2]);

    await awaitLaunchWindow(liveSet, launch);

    const first = fireSynced(
      liveSet,
      LiveAPI.from(livePath.track(1).clipSlot(0)),
      launch,
    );
    const second = fireSynced(
      liveSet,
      LiveAPI.from(livePath.track(2).clipSlot(0)),
      launch,
    );

    expect(first).toBe(second);
    expect(made.log.filter((entry) => entry === "quant 4")).toHaveLength(2);
    expect(offLoopStart(made.playheadAtStart("t1/s0"))).toBeLessThan(0.03);
    expect(offLoopStart(made.playheadAtStart("t2/s0"))).toBeLessThan(0.03);
  });

  // Song 2, playhead 10 of 32: 22 beats (12.2 s) to the start. Loop off, the
  // 2 bar grid fits 8 beats before it: 14 beats (7.8 s) of waiting.
  describe("the refusal to wait for a start that is too far off", () => {
    const WORLD = {
      tempo: TEMPO,
      songTime: 2,
      loops: [{ track: 0, length: 32, position: 10 }],
    };

    it("estimates the wait to the largest grid that fits with the loop off", () => {
      setupSyncedWorld(WORLD);

      // 9 s left after the 5 s margin
      expect(
        syncedLaunch(LiveAPI.from(livePath.liveSet), [1], Date.now() + 14_000)
          .reference,
      ).toBe("t0/s0");
    });

    it("uses the whole time to the start when a wrap comes before it", () => {
      setupSyncedWorld({ ...WORLD, arrangementLoop: { length: 12 } });

      expect(() =>
        syncedLaunch(LiveAPI.from(livePath.liveSet), [1], Date.now() + 14_000),
      ).toThrow("next loops in 12.2s, too long for this call to wait");
    });

    it("keeps the estimate when no wrap comes before the start", () => {
      setupSyncedWorld({ ...WORLD, arrangementLoop: { length: 100 } });

      expect(
        syncedLaunch(LiveAPI.from(livePath.liveSet), [1], Date.now() + 14_000)
          .reference,
      ).toBe("t0/s0");
    });

    it("keeps the estimate when the transport is past the loop's end", () => {
      // 22 beats to the start; the sum 36 is on the 1 bar grid only, so 18
      // beats (10 s) of waiting: inside a 12 s limit, though 22 beats (12.2 s)
      // are not
      setupSyncedWorld({
        ...WORLD,
        songTime: 14,
        arrangementLoop: { length: 12 },
      });

      expect(
        syncedLaunch(LiveAPI.from(livePath.liveSet), [1], Date.now() + 17_000)
          .reference,
      ).toBe("t0/s0");
    });

    it("lets a launch that needs no wait through whatever the loop", () => {
      setupSyncedWorld({
        ...WORLD,
        songTime: 5.5,
        loops: [{ track: 0, length: 32, position: 5.5 }],
        arrangementLoop: { length: 12 },
      });

      expect(
        syncedLaunch(LiveAPI.from(livePath.liveSet), [1], Date.now() + 1000)
          .reference,
      ).toBe("t0/s0");
    });
  });

  it("refuses a start further off than the wait allows, without waiting", () => {
    setupSyncedWorld({
      tempo: TEMPO,
      songTime: 2.63,
      loops: [{ track: 0, length: 32, position: 14.63 }],
      arrangementLoop: { length: 12 },
    });

    // 13.37 beats of waiting is 7.4 s
    expect(() =>
      syncedLaunch(LiveAPI.from(livePath.liveSet), [1], Date.now() + 10_000),
    ).toThrow("too long for this call to wait");
  });

  it("gives up at once when a wrap leaves the loop start on no usable grid", async () => {
    const made = setupSyncedWorld({
      tempo: TEMPO,
      songTime: 2,
      loops: [{ track: 0, length: 32, position: 6 }],
      // 5.25 beats move the sum 28 to 22.75: on a 1/16 only
      arrangementLoop: { length: 5.25 },
      fires: STOP_FIRES,
    });
    const liveSet = LiveAPI.from(livePath.liveSet);
    const launch = syncedLaunch(liveSet, [1]);
    let ticks = 0;

    made.onTick(() => {
      ticks++;
    });

    await awaitLaunchWindow(liveSet, launch);

    // The wrap is 3.25 beats on: about 90 polls of 20 ms, not the deadline
    expect(ticks).toBeLessThan(100);
    expect(
      fireSynced(liveSet, LiveAPI.from(livePath.track(1).clipSlot(0)), launch),
    ).toBeNull();
  });

  it("gives up as soon as the reference stops playing", async () => {
    const made = setupSyncedWorld({
      tempo: TEMPO,
      songTime: 2.63,
      loops: [{ track: 0, length: 32, position: 14.63 }],
      arrangementLoop: { length: 12 },
      fires: STOP_FIRES,
    });
    const liveSet = LiveAPI.from(livePath.liveSet);
    const launch = syncedLaunch(liveSet, [1]);
    let ticks = 0;

    made.onTick(() => {
      if (++ticks === 3) {
        made.stopLoop(0);
      }
    });

    await awaitLaunchWindow(liveSet, launch);

    expect(ticks).toBe(3);
    expect(
      fireSynced(liveSet, LiveAPI.from(livePath.track(1).clipSlot(0)), launch),
    ).toBeNull();
  });
});
