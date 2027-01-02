// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

// A stop runs in V8 while an earlier call still holds for its own stop: the
// write queue lets it past. Both calls have to answer for themselves.

import { afterEach, describe, expect, it, vi } from "vitest";
import { clearAutoStop } from "#src/tools/session/helpers/playback/auto-stop/auto-stop.ts";
import { playback } from "#src/tools/session/playback.ts";
import { DONE, FILING, setupListeners } from "./listener-test-helpers.ts";
import { setupTransport, type Transport } from "./auto-stop-test-helpers.ts";

const PLAY = {
  action: "play-arrangement",
  startTime: "2|1",
  endAfter: "8bar",
} as const;
const CANCELLED = "cancelled by another playback call";

type StopArgs = { startTime?: string; loopStart?: string; loopEnd?: string };
type Answer = Awaited<ReturnType<typeof playback>>;

/**
 * Send a stop once, on the first wait tick a condition holds.
 * @param world - The transport
 * @param when - When to send it
 * @param args - The stop's other args
 * @returns The stop's answer, once it has been sent, and when it was
 */
function stopOnce(
  world: Transport,
  when: () => boolean,
  args: StopArgs = {},
): { answer: () => Promise<Answer>; sentAt: () => number } {
  let answer: Answer | Promise<Answer> | undefined;
  let sent = false;
  let sentAt = 0;

  world.onTick(() => {
    // Set first: a stop that waits ticks before it returns.
    if (!sent && when()) {
      sent = true;
      sentAt = world.now();
      answer = playback({ action: "stop", ...args });
    }
  });

  return {
    answer: async () => {
      expect(answer).toBeDefined();

      return (await answer) as Answer;
    },
    sentAt: () => sentAt,
  };
}

afterEach(async () => {
  clearAutoStop();
  await Promise.resolve();
  vi.mocked(globalThis.messnamed).mockReset();
  vi.unstubAllGlobals();
});

describe("playback - a stop during another call's hold", () => {
  it("releases a play at once, and both read as stopped", async () => {
    // Live still answers "playing" for a moment after a stop.
    const world = setupTransport({ stopLagMs: 60 });
    const stop = stopOnce(world, () => world.songTime() >= 8);

    const played = await playback(PLAY);

    expect(played).toStrictEqual({
      playing: false,
      autoStop: CANCELLED,
      loop: false,
    });
    expect(await stop.answer()).toStrictEqual({ playing: false });
    expect(world.isPlaying()).toBe(false);
    expect(world.songTime()).toBeLessThan(8.5);
    expect(world.now() - stop.sentAt()).toBeLessThan(100);
  });

  it("releases a wait-for-stop with the same line", async () => {
    const world = setupTransport();

    await playback(PLAY, { deadline: world.now() });
    stopOnce(world, () => world.songTime() >= 8);

    expect(await playback({ action: "wait-for-stop" })).toStrictEqual({
      playing: false,
      autoStop: CANCELLED,
    });
    // Asked again, it has nothing to wait for.
    expect(await playback({ action: "wait-for-stop" })).toStrictEqual({
      playing: false,
      autoStop: "no stop armed",
    });
  });

  it("waits for the listeners after the stop, in both calls", async () => {
    const world = setupTransport();

    // Never done, so a call that waited for them says so.
    setupListeners(world, [FILING]);

    const stop = stopOnce(world, () => world.songTime() >= 8);
    const played = await playback(PLAY);

    expect(played.autoStop).toBe(CANCELLED);
    expect(played.analyzers).toMatch(/^still measuring/);

    const stopped = await stop.answer();

    expect(stopped.analyzers).toMatch(/^still measuring/);
  });

  it("keeps how the play ended when the stop comes while its listeners finish", async () => {
    const world = setupTransport();

    setupListeners(world, [FILING, FILING, FILING, FILING, DONE]);

    const stop = stopOnce(
      world,
      () => world.songTime() > 4 && !world.isPlaying(),
    );
    const played = await playback({ ...PLAY, endAfter: "1bar" });

    expect(played).toStrictEqual({
      playing: false,
      autoStop: "stopped after 1bar",
      loop: false,
    });
    expect(await stop.answer()).toStrictEqual({ playing: false });
  });

  it("keeps how the play ended when the stop comes before its hold looks again", async () => {
    const world = setupTransport();
    let stopped: Answer | Promise<Answer> | undefined;

    world.onTick(() => {
      if (stopped == null && world.songTime() >= 7.9) {
        // Runs between the watch ending and the hold's next poll.
        const { call } = world.liveSet;
        const real = call.getMockImplementation();

        call.mockImplementation((method: string, ...args: unknown[]) => {
          if (method === "stop_playing" && stopped == null) {
            stopped = Promise.resolve().then(() =>
              playback({ action: "stop" }),
            );
          }

          return real?.(method, ...args);
        });
      }
    });

    const played = await playback({ ...PLAY, endAfter: "1bar" });

    expect(played.autoStop).toBe("stopped after 1bar");
    expect(await stopped).toStrictEqual({ playing: false });
  });

  it("answers a later wait-for-stop at once, whatever the listeners do", async () => {
    const world = setupTransport({ playing: true });

    setupListeners(world, [DONE]);
    await playback({ action: "stop" });
    world.stall(60_000);
    setupListeners(world, [FILING]);

    const before = world.now();

    expect(await playback({ action: "wait-for-stop" })).toStrictEqual({
      playing: false,
      autoStop: "no stop armed",
    });
    expect(world.now()).toBe(before);
  });

  it("reports the timeline the play used, not what the stop wrote", async () => {
    const world = setupTransport();
    const stop = stopOnce(world, () => world.songTime() >= 8, {
      startTime: "9|1",
      loopStart: "5|1",
      loopEnd: "7|1",
    });

    expect(await playback(PLAY)).toStrictEqual({
      playing: false,
      autoStop: CANCELLED,
      loop: false,
    });
    expect(await stop.answer()).toStrictEqual({ playing: false });
    expect(world.liveSet.set).toHaveBeenCalledWith("loop_start", 16);
    expect(world.liveSet.set).toHaveBeenCalledWith("start_time", 32);
  });
});
