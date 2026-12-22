// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it, vi } from "vitest";
import { isWriteCall } from "#src/mcp-server/rpc/write-queue/write-calls.ts";
import {
  beginWarningCapture,
  endWarningCapture,
} from "#src/shared/max/v8-warning-capture.ts";
import { playback } from "#src/tools/session/playback.ts";
import {
  OWN_QUANTIZATION,
  setupSyncedWorld,
  type WorldOptions,
} from "./synced-launch-test-helpers.ts";

const SYNCED = "play-session-clips-synced" as const;

/**
 * @param options - What the Set holds, over a reference loop on t0 and the
 *   slot t1/s0 to fire
 * @returns The world
 */
function world(
  options: WorldOptions = {},
): ReturnType<typeof setupSyncedWorld> {
  return setupSyncedWorld({
    songTime: 3,
    loops: [{ track: 0, length: 8, position: 3 }],
    fires: [{ track: 1, scene: 0 }],
    ...options,
  });
}

/**
 * Run a call in a fresh request, as V8 does, and say what its write runs
 * proved. A throw is swallowed: the verdict is what is under test.
 * @param action - The playback action
 * @param path - The slots to fire
 * @returns "none" when it provably changed nothing in the Set, "maybe" when it
 *   may have, undefined when no write run reported
 */
async function verdictOf(
  action: typeof SYNCED | "play-session-clips",
  path = "t1/s0",
): Promise<"none" | "maybe" | undefined> {
  const capture = beginWarningCapture();

  try {
    // Only a synced launch that waits answers late
    await Promise.resolve(playback({ action, path }));
  } catch {
    // The verdict is what is under test.
  }

  const { writes } = capture;

  endWarningCapture(capture);

  return writes;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("a synced launch and Live's undo history", () => {
  it.each([
    [SYNCED, true],
    ["play-session-clips", false],
    ["stop-session-clips", false],
    ["stop-all-session-clips", false],
  ])("%s goes through the write queue: %s", (action, queued) => {
    expect(isWriteCall("ppal-playback", { action })).toBe(queued);
  });

  it("counts as a change when a clip fired in sync", async () => {
    const { log } = world();

    expect(await verdictOf(SYNCED)).toBe("maybe");
    expect(log).toContain("quant 4");
  });

  it("counts as a change when it waited for the loop start first", async () => {
    world({ songTime: 2, loops: [{ track: 0, length: 8, position: 0 }] });

    expect(await verdictOf(SYNCED)).toBe("maybe");
  });

  it.each([
    ["the transport is stopped", { playing: false }],
    ["nothing is playing to sync to", { loops: [] }],
  ])(
    "changed nothing when %s and the clip fires plainly",
    async (_what, options) => {
      const { log } = world(options);

      expect(await verdictOf(SYNCED)).toBe("none");
      expect(log).toStrictEqual(["fire t1/s0"]);
    },
  );

  it("changed nothing when a stopped transport is restarted for two clips", async () => {
    const { liveSet } = world({
      playing: false,
      loops: [],
      fires: [
        { track: 1, scene: 0 },
        { track: 2, scene: 0 },
      ],
      trackCount: 3,
    });

    expect(await verdictOf(SYNCED, "t1/s0,t2/s0")).toBe("none");
    expect(liveSet.call).toHaveBeenCalledWith("start_playing");
  });

  it("changed nothing when every target is skipped", async () => {
    world({ fires: [{ track: 1, scene: 0, clip: false }] });

    expect(await verdictOf(SYNCED)).toBe("none");
  });

  it("changed nothing when the loops are out of step and it is refused", async () => {
    world({
      loops: [
        { track: 0, length: 8, position: 3 },
        { track: 2, length: 3, position: 1 },
      ],
      trackCount: 3,
    });

    expect(await verdictOf(SYNCED)).toBe("none");
  });

  it("counts as a change when the fire throws after the quantization was written", async () => {
    const { log } = world({ fires: [{ track: 1, scene: 0, throws: true }] });

    expect(await verdictOf(SYNCED)).toBe("maybe");
    expect(log).toStrictEqual([
      "quant 4",
      "fire t1/s0",
      `quant ${OWN_QUANTIZATION}`,
    ]);
  });

  it("changed nothing when the plain fire throws, as nothing was written", async () => {
    world({
      playing: false,
      fires: [{ track: 1, scene: 0, throws: true }],
    });

    expect(await verdictOf(SYNCED)).toBe("none");
  });

  it("counts as a change for a fire in sync that comes after a plain one", async () => {
    world({
      fires: [
        { track: 1, scene: 0, clip: false, group: true },
        { track: 2, scene: 0 },
      ],
      trackCount: 3,
    });

    expect(await verdictOf(SYNCED, "t1/s0,t2/s0")).toBe("maybe");
  });
});
