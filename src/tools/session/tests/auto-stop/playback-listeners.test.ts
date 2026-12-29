// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

// A listener saves its last bar a moment after the transport stops. A call that
// stopped it answers only then, so the calls queued behind it find that bar.

import { afterEach, describe, expect, it, vi } from "vitest";
import { handlePluginHostResponse } from "#src/live-api-adapter/protocols/plugin-host-v8-protocol.ts";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import { stopPlaybackIfNeeded } from "#src/tools/live-set/helpers/locator-updates.ts";
import { clearAutoStop } from "#src/tools/session/helpers/playback/auto-stop/auto-stop.ts";
import { playback } from "#src/tools/session/playback.ts";
import { setupTransport, type Transport } from "./auto-stop-test-helpers.ts";

const SECTION = {
  action: "play-arrangement",
  startTime: "1|1",
  endTime: "2|1",
} as const;

const PLAYING = { playing: true, filing: false };
const FILING = { playing: false, filing: true };
const DONE = { playing: false, filing: false };

type Status = typeof PLAYING;

/**
 * Listeners that give these answers after the stop, one per ask, and then the
 * last one for good. Until the transport stops they are playing.
 * @param world - The transport
 * @param listeners - Each listener's answers
 * @returns How many times they were asked after the stop
 */
function setupListeners(
  world: Transport,
  ...listeners: Status[][]
): () => number {
  let asks = 0;

  vi.mocked(globalThis.messnamed).mockImplementation(
    (_bus: string, ...args: unknown[]) => {
      const { op } = JSON.parse(args[2] as string) as { op: string };

      if (op !== "listener_status") {
        return;
      }

      for (const answers of listeners) {
        const status = world.isPlaying()
          ? PLAYING
          : (answers[asks] ?? answers.at(-1));

        handlePluginHostResponse(
          args[1] as string,
          JSON.stringify({ success: true, listener: true, ...status }),
        );
      }

      asks += world.isPlaying() ? 0 : 1;
    },
  );

  return () => asks;
}

afterEach(async () => {
  clearAutoStop();
  await Promise.resolve();
  vi.mocked(globalThis.messnamed).mockReset();
  vi.unstubAllGlobals();
});

describe("playback - waiting for listeners after a stop", () => {
  it("answers a play that stopped once every listener is done", async () => {
    const world = setupTransport();
    const asks = setupListeners(
      world,
      [PLAYING, FILING, DONE],
      [PLAYING, PLAYING, FILING, FILING, DONE],
    );

    const result = await playback(SECTION);

    expect(asks()).toBe(5);
    expect(result).toStrictEqual(
      expect.objectContaining({ playing: false, autoStop: "stopped at 2|1" }),
    );
    expect(result).not.toHaveProperty("listeners");
  });

  it("waits after a stop, and answers a wait-for-stop the same way", async () => {
    const world = setupTransport({ playing: true });
    const asks = setupListeners(world, [PLAYING, FILING, DONE]);

    await playback({ action: "stop" });
    expect(asks()).toBe(3);

    // A play longer than its call can hold, then a wait for the rest.
    const armed = await playback(
      { ...SECTION, endTime: "9|1" },
      { deadline: Date.now() + 10_000 },
    );

    expect(armed.playing).toBe(true);

    const again = setupListeners(world, [PLAYING, FILING, DONE]);

    await playback({ action: "wait-for-stop" });
    expect(again()).toBe(3);
  });

  it("waits when the user stops the play first", async () => {
    const world = setupTransport();
    const asks = setupListeners(world, [PLAYING, FILING, DONE]);

    world.onTick(() => {
      if (world.songTime() > 2) {
        world.userStops();
      }
    });

    const result = await playback(SECTION);

    expect(result.autoStop).toMatch(/^stopped early at /);
    expect(asks()).toBe(3);
  });

  it("waits after a stop made to edit locators", async () => {
    const world = setupTransport({ playing: true });
    const asks = setupListeners(world, [PLAYING, FILING, DONE]);

    await stopPlaybackIfNeeded(LiveAPI.from(livePath.liveSet));

    expect(asks()).toBe(3);
  });

  it("gives up after a second, and says so", async () => {
    const world = setupTransport({ playing: true });
    const asks = setupListeners(world, [FILING]);

    const result = await playback({ action: "stop" });

    // The first look, then 50 polls.
    expect(asks()).toBe(51);
    expect(result.listeners).toMatch(/^still measuring/);
  });

  it("says nothing of listeners when the user has pressed play again", async () => {
    const world = setupTransport();

    setupListeners(world, [PLAYING]);

    let stopped = false;

    world.onTick(() => {
      if (stopped && !world.isPlaying()) {
        world.start();
      }

      stopped ||= world.songTime() > 0 && !world.isPlaying();
    });

    const result = await playback(SECTION);

    expect(world.isPlaying()).toBe(true);
    expect(result.playing).toBe(true);
    expect(result.autoStop).toBe("stopped at 2|1");
    expect(result).not.toHaveProperty("listeners");
  });

  it("reads playing, and doesn't wait, when a landed stop is repeated over a new play", async () => {
    const world = setupTransport();

    setupListeners(world, [DONE]);
    await playback(SECTION);
    world.stall(5000);
    world.start();

    const before = world.now();

    expect(await playback({ action: "wait-for-stop" })).toStrictEqual({
      playing: true,
      autoStop: "stopped at 2|1",
    });
    expect(world.now()).toBe(before);
  });

  it("ends the wait after a stop once the user presses play", async () => {
    // Live still reads as playing for a moment after the stop.
    const world = setupTransport({ playing: true, stopLagMs: 60 });
    const stoppedAt = world.now();

    setupListeners(world, [FILING]);

    world.onTick(() => {
      if (world.now() - stoppedAt === 100) {
        world.start();
      }
    });

    const result = await playback({ action: "stop" });

    expect(result.playing).toBe(true);
    expect(world.now() - stoppedAt).toBe(100);
    expect(result).not.toHaveProperty("listeners");
  });

  it("doesn't take Live's late answer after a stop for a new play", async () => {
    const world = setupTransport({ playing: true, stopLagMs: 60 });
    const asks = setupListeners(world, [PLAYING, DONE]);

    const stopped = await playback({ action: "stop" });

    expect(stopped.playing).toBe(false);
    expect(asks()).toBe(2);

    // The same for a stop at endTime, with no listener to wait for.
    setupTransport({ stopLagMs: 60 });
    vi.mocked(globalThis.messnamed).mockReset();

    const section = await playback(SECTION);

    expect(section.playing).toBe(false);
  });

  it("doesn't wait with no listener, nor when nothing stopped", async () => {
    setupTransport({ playing: true });
    expect(playback({ action: "stop" })).not.toBeInstanceOf(Promise);

    const world = setupTransport();
    const asks = setupListeners(world, [FILING]);

    playback({ action: "update-arrangement", startTime: "3|1" });
    expect(asks()).toBe(0);

    // Moved back: the transport plays on.
    world.onTick(() => {
      if (world.songTime() > 2) {
        world.moveTo(1);
      }
    });

    const result = await playback(SECTION);

    expect(result.autoStop).toMatch(/^cancelled/);
    expect(result).not.toHaveProperty("listeners");
    expect(asks()).toBe(0);
  });
});
