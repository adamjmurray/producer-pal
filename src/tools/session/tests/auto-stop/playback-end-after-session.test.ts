// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  beginLiveApiScope,
  endLiveApiScope,
} from "#src/live-api-adapter/live-api-release.ts";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import {
  registerMockObject,
  type RegisteredMockObject,
} from "#src/test/mocks/mock-registry.ts";
import { clearAutoStop } from "#src/tools/session/helpers/playback/auto-stop/auto-stop.ts";
import { playback } from "#src/tools/session/playback.ts";
import {
  setupTransport,
  type TransportOptions,
} from "./auto-stop-test-helpers.ts";

const PLAY = "play-session-clips";
const WAIT = "wait-for-stop" as const;

type World = ReturnType<typeof setupTransport>;

interface SlotOptions {
  /** The slot is empty on an armed track */
  records?: boolean;
  /** Its fire throws */
  breaks?: boolean;
  /** A group track's slot, with no tracks inside */
  group?: boolean;
}

/** How long after a fire its track shows it, as in Live: not in the same request */
const FIRE_SHOWS_MS = 60;

/**
 * A Set of tracks with a slot each in scene 0, and the scene. A fire over a
 * playing transport waits for the next bar, like a 1 Bar launch quantization
 * (or launches at once with `quantum: 0`); from a stopped one it starts the
 * transport.
 * @param options - The transport, and the launch quantization in beats
 * @param slots - One per track
 * @returns The transport and the slots
 */
function setupSession(
  options: TransportOptions & { quantum?: number },
  slots: SlotOptions[] = [{}],
): { world: World; slots: RegisteredMockObject[] } {
  const { quantum = 4 } = options;
  const world = setupTransport({ ...options, trackCount: slots.length });
  let landsAt: number | null = null;
  let showsAt = 0;

  const launch = (): void => {
    if (!world.isPlaying()) {
      world.start();
    } else if (quantum > 0) {
      landsAt = Math.floor(world.songTime() / quantum) * quantum + quantum;
      showsAt = world.now() + FIRE_SHOWS_MS;
    }
  };

  registerMockObject("scene0", {
    path: livePath.scene(0),
    methods: { fire: launch },
  });

  const registered = slots.map(({ records, breaks, group }, index) => {
    const path = livePath.track(index).clipSlot(0);

    registerMockObject(`track${index}`, {
      path: livePath.track(index),
      type: "Track",
      properties: {
        can_be_armed: 1,
        arm: records ? 1 : 0,
        get fired_slot_index() {
          return landsAt != null &&
            world.now() >= showsAt &&
            world.songTime() < landsAt
            ? 0
            : -1;
        },
      },
    });

    if (!records && !group) {
      registerMockObject(`clip${index}`, {
        path: livePath.track(index).clipSlot(0).clip(),
      });
    }

    return registerMockObject(path, {
      path,
      properties: {
        has_clip: records || group ? 0 : 1,
        controls_other_clips: group ? 1 : 0,
      },
      methods: {
        fire: () => {
          if (breaks) {
            throw new Error("fire failed");
          }

          launch();
        },
      },
    });
  });

  return { world, slots: registered };
}

/**
 * @param songTime - Where the playhead is, in beats
 * @returns A transport playing there
 */
function playingAt(songTime: number): TransportOptions {
  return { playing: true, songTime };
}

// A request's scope, as the device opens one: without it, the watch's own
// scope would release the objects the held call still uses.
beforeEach(() => {
  beginLiveApiScope();
});

afterEach(async () => {
  clearAutoStop();
  await Promise.resolve();
  endLiveApiScope();
  vi.unstubAllGlobals();
});

describe("playback - session playback with endAfter", () => {
  it("counts from the start a fire gives a stopped transport", async () => {
    const { world } = setupSession({ startTime: 8 });

    const result = await playback({
      action: PLAY,
      path: "t0/s0",
      endAfter: "2bar",
    });

    expect(result).toStrictEqual(
      expect.objectContaining({
        playing: false,
        autoStop: "stopped after 2bar",
      }),
    );
    expect(world.songTime()).toBeGreaterThanOrEqual(16);
    expect(world.songTime()).toBeLessThan(16.2);
  });

  // endAfter 1bar; a fire over a playing transport launches at the next bar
  // (beat 4), so a bar from there is beat 8.
  it.each([
    ["once the launch lands", playingAt(2.6), [{}], PLAY, "t0/s0", 8],
    [
      "from the fire when the launch has no quantization, which never shows",
      { ...playingAt(2.6), quantum: 0 },
      [{}],
      PLAY,
      "t0/s0",
      6.6,
    ],
    [
      "from the call for a group track's slot, which isn't waited on",
      playingAt(2.6),
      [{ group: true }],
      PLAY,
      "t0/s0",
      6.6,
    ],
    [
      "from the restart that lines up several clips",
      {},
      [{}, {}],
      PLAY,
      "t0/s0,t1/s0",
      4,
    ],
    [
      "once several clips launch over a running take, with no restart",
      { ...playingAt(2.6), recording: true },
      [{}, {}],
      PLAY,
      "t0/s0,t1/s0",
      8,
    ],
    ["a scene from a stopped transport", {}, [{}], "play-scene", "s0", 4],
    [
      "a scene once its clips launch",
      playingAt(1),
      [{}, {}],
      "play-scene",
      "s0",
      8,
    ],
    [
      "waiting only on the slots that fired (t1's empty one is skipped)",
      playingAt(2.6),
      [{}, { records: true }],
      PLAY,
      "t0/s0,t1/s0",
      8,
    ],
    [
      "a scene's clips, not its empty slots",
      playingAt(1),
      [{}, { records: true }],
      "play-scene",
      "s0",
      8,
    ],
  ] as Array<
    [
      string,
      TransportOptions & { quantum?: number },
      SlotOptions[],
      string,
      string,
      number,
    ]
  >)("counts %s", async (_, options, slots, action, path, stopsAt) => {
    const { world } = setupSession(options, slots);

    const result = await playback({ action, path, endAfter: "1bar" });

    expect(result.autoStop).toBe("stopped after 1bar");
    expect(world.songTime()).toBeGreaterThanOrEqual(stopsAt);
    expect(world.songTime()).toBeLessThan(stopsAt + 0.2);
  });

  it("says the transport stopped early, and how much played", async () => {
    const { world } = setupSession({});

    world.onTick(() => {
      if (world.songTime() >= 4.5) {
        world.userStops();
      }
    });

    const result = await playback({
      action: PLAY,
      path: "t0/s0",
      endAfter: "4bar",
    });

    expect(result.autoStop).toBe("stopped early after 1bar");
  });

  it("holds for wait-for-stop past one call", async () => {
    setupSession({});

    const first = await playback({
      action: PLAY,
      path: "t0/s0",
      endAfter: "20bar",
    });

    expect(first.autoStop).toMatch(/^playing, about \d+s left/);
    expect(await playback({ action: WAIT })).toStrictEqual({
      playing: false,
      autoStop: "stopped after 20bar",
    });
  });

  it("arms nothing when nothing fired", () => {
    const { world } = setupSession({}, [{ records: true }, { records: true }]);

    const result = playback({
      action: PLAY,
      path: "t0/s0,t1/s0",
      endAfter: "1bar",
    });

    expect(result).not.toBeInstanceOf(Promise);
    expect(result).toStrictEqual(
      expect.objectContaining({
        playing: false,
        autoStop: "no stop armed: nothing fired",
      }),
    );
    expect(world.isPlaying()).toBe(false);
  });

  it("says it armed nothing, not how an earlier call's stop stands", async () => {
    const { world } = setupSession({}, [{ records: true }, { records: true }]);

    void playback(
      { action: "play-arrangement", endTime: "9|1" },
      { deadline: world.now() },
    );

    const result = await playback({
      action: PLAY,
      path: "t0/s0,t1/s0",
      endAfter: "1bar",
    });

    expect(result.autoStop).toBe("no stop armed: nothing fired");
    expect(result.playing).toBe(true);
  });

  it("says how much played in the meter endAfter was read in", async () => {
    const { world } = setupSession({});

    world.onTick(() => {
      // A scene changed the meter while it played.
      world.setNumerator(3);

      if (world.songTime() >= 6.5) {
        world.userStops();
      }
    });

    const result = await playback({
      action: PLAY,
      path: "t0/s0",
      endAfter: "4bar",
    });

    expect(result.autoStop).toBe("stopped early after 1bar+n/2");
  });

  it("still reports the slot that fired when another throws", async () => {
    setupSession({}, [{}, { breaks: true }]);

    const result = await playback({
      action: PLAY,
      path: "t0/s0,t1/s0",
      endAfter: "1bar",
    });

    expect(result.autoStop).toBe("stopped after 1bar");
    expect(result.clip).toStrictEqual([
      { id: "clip0", path: "t0/s0" },
      {
        path: "t1/s0",
        ok: false,
        detail: expect.stringContaining("fire failed"),
      },
    ]);
  });
});

describe("playback - recording with endAfter", () => {
  it.each([
    ["2bar", "recording 4bar, cut short by endAfter 2bar"],
    // Live may round the record length up past it: no claim either way.
    ["4bar", "recording 4bar"],
  ])("with endAfter %s, the slot says %s", async (endAfter, detail) => {
    const { slots } = setupSession({}, [{ records: true }]);

    const result = await playback({
      action: PLAY,
      path: "t0/s0",
      record: true,
      slotRecordLength: "4bar",
      endAfter,
    });

    expect(slots[0]?.call).toHaveBeenCalledWith("fire", 16);
    expect(result.clip).toStrictEqual({ path: "t0/s0", detail });
    expect(result.autoStop).toBe(`stopped after ${endAfter}`);
  });
});
