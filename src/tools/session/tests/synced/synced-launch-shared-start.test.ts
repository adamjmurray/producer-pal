// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it, vi } from "vitest";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import {
  fireSynced,
  syncedLaunch,
  type SyncedLaunch,
} from "#src/tools/session/helpers/playback/synced-launch.ts";
import {
  DRIFTING_LOOP,
  OWN_QUANTIZATION,
  setupSyncedWorld,
  type WorldOptions,
} from "./synced-launch-test-helpers.ts";

// A call's clips all aim at the loop start the first one fixed, while song
// time moves on between their fires. At 120 BPM the guard is 0.3 beats and
// the margin for a later clip 0.06.
const DRIFTING: WorldOptions = {
  ...DRIFTING_LOOP,
  fires: [
    { track: 1, scene: 0 },
    { track: 2, scene: 0 },
  ],
};

afterEach(() => {
  vi.unstubAllGlobals();
});

/**
 * @param track - The track whose scene 0 to fire
 * @param launch - Where to start
 * @returns Seconds until the clip starts, or null when it fired plain
 */
function fireTrack(track: number, launch: SyncedLaunch): number | null {
  return fireSynced(
    LiveAPI.from(livePath.liveSet),
    LiveAPI.from(livePath.track(track).clipSlot(0)),
    launch,
  );
}

/**
 * @param world - Options for the world
 * @returns Handles on it, and the launch for tracks 1 and 2
 */
function setup(world: WorldOptions): {
  world: ReturnType<typeof setupSyncedWorld>;
  launch: SyncedLaunch;
} {
  const made = setupSyncedWorld(world);

  return {
    world: made,
    launch: syncedLaunch(LiveAPI.from(livePath.liveSet), [1, 2]),
  };
}

/**
 * @param world - The world
 * @param launch - The call's launch
 */
function expectSecondPlain(
  world: ReturnType<typeof setupSyncedWorld>,
  launch: SyncedLaunch,
): void {
  expect(fireTrack(2, launch)).toBeNull();
  expect(world.log.slice(3)).toStrictEqual(["fire t2/s0"]);
}

describe("fireSynced across the slots of one call", () => {
  it("fires every slot on the same loop start, and reports one time", () => {
    const { world, launch } = setup({ ...DRIFTING, driftPerFire: 0.02 });
    const first = fireTrack(1, launch);
    const second = fireTrack(2, launch);

    // Both on the 1/8 grid that lands on 28, not the 4 bar one that lands on 32
    expect(world.log).toStrictEqual([
      "quant 10",
      "fire t1/s0",
      `quant ${OWN_QUANTIZATION}`,
      "quant 10",
      "fire t2/s0",
      `quant ${OWN_QUANTIZATION}`,
    ]);
    expect(second).toBe(first);
    expect(first).toBe(0.2);
  });

  it("fires plainly once song time has reached the loop start", () => {
    const { world, launch } = setup({ ...DRIFTING, driftPerFire: 0.5 });

    expect(fireTrack(1, launch)).toBe(0.2);
    expectSecondPlain(world, launch);
  });

  it("fires plainly when the loop start is nearer than the margin", () => {
    // The second fire is at 27.95: 0.05 beats off
    const { world, launch } = setup({ ...DRIFTING, driftPerFire: 0.26 });

    expect(fireTrack(1, launch)).toBe(0.2);
    expectSecondPlain(world, launch);
  });

  it("fires plainly once the reference has restarted, even with song time wrapped", () => {
    const { world, launch } = setup({
      ...DRIFTING,
      arrangementLoop: { length: 28 },
      driftPerFire: 0.5,
    });

    expect(fireTrack(1, launch)).toBe(0.2);
    expectSecondPlain(world, launch);
  });

  it("fires plainly when the reference stopped playing since the first fire", () => {
    const { world, launch } = setup(DRIFTING);

    expect(fireTrack(1, launch)).toBe(0.2);
    world.stopLoop(0);
    expectSecondPlain(world, launch);
  });

  // The reference has restarted by the second fire, but song time plus the
  // beats to its next start is on the grid again (the loop is a whole grid
  // long): only the restart tells it the aimed start was missed.
  it("fires plainly when the reference restarted since the first fire", () => {
    const { world, launch } = setup({
      ...DRIFTING,
      songTime: 6,
      loops: [{ track: 0, length: 4, position: 2 }],
      driftPerFire: 2.1,
    });

    expect(fireTrack(1, launch)).toBe(1);
    expectSecondPlain(world, launch);
  });

  it("fires plainly when song time was moved since the first fire", () => {
    // Loop start 28, 0.5 beats off, on the 1/4 grid. A locate of 0.25 beats
    // leaves it off the grid: Live would land 0.25 beats late.
    const { world, launch } = setup({
      songTime: 27.5,
      loops: [{ track: 0, length: 4, position: 3.5 }],
      fires: DRIFTING.fires,
      locatePerFire: -0.25,
    });

    expect(fireTrack(1, launch)).toBe(0.3);
    expectSecondPlain(world, launch);
  });

  it("counts a loop start passed during the call against a start aimed past the guard", () => {
    // 0.2 beats off is inside the 0.3 beat guard: aimed at the start after it,
    // 4.2 beats away. Once the reference restarts, that one is 0.2 beats off
    // again and a later clip can still hit it.
    const { world, launch } = setup({
      ...DRIFTING,
      songTime: 27.8,
      loops: [{ track: 0, length: 4, position: 3.8 }],
      driftPerFire: 0.3,
    });

    expect(fireTrack(1, launch)).toBe(2.1);
    expect(fireTrack(2, launch)).toBe(2.1);
    expect(world.log.filter((entry) => entry.startsWith("quant"))).toHaveLength(
      4,
    );
  });

  it("keeps firing plainly when the first found no grid, even if one would fit later", () => {
    // Loop start 8 is 8 beats off: no grid reaches it yet. After the first
    // fire it is 3 beats off, when the 4 beat grid would.
    const { world, launch } = setup({
      ...DRIFTING,
      driftPerFire: 5,
      songTime: 0,
      loops: [{ track: 0, length: 8, position: 0 }],
    });

    expect(fireTrack(1, launch)).toBeNull();
    expect(fireTrack(2, launch)).toBeNull();
    expect(world.log).toStrictEqual(["fire t1/s0", "fire t2/s0"]);
  });

  it("puts a later slot's quantization back when its fire throws", () => {
    const { world, launch } = setup({
      ...DRIFTING,
      fires: [
        { track: 1, scene: 0 },
        { track: 2, scene: 0, throws: true },
      ],
    });

    fireTrack(1, launch);

    expect(() => fireTrack(2, launch)).toThrow("fire failed");
    expect(world.log.slice(3)).toStrictEqual([
      "quant 10",
      "fire t2/s0",
      `quant ${OWN_QUANTIZATION}`,
    ]);
  });

  it("leaves the aim to the first slot that holds a clip", () => {
    const { world, launch } = setup({
      ...DRIFTING,
      fires: [
        { track: 1, scene: 0, clip: false },
        { track: 2, scene: 0 },
      ],
    });

    expect(fireTrack(1, launch)).toBeNull();
    expect(launch.aim).toBeUndefined();
    expect(fireTrack(2, launch)).toBe(0.2);
    expect(launch.aim?.grid?.value).toBe(10);
    expect(world.log).toStrictEqual([
      "fire t1/s0",
      "quant 10",
      "fire t2/s0",
      `quant ${OWN_QUANTIZATION}`,
    ]);
  });
});
