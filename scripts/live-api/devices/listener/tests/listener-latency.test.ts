// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { clockedListener } from "./helpers/listener-clock-test-helpers.ts";
import {
  SONG,
  barOf,
  levelOf,
  wrongLevel,
} from "./helpers/listener-song-test-helpers.ts";
import {
  DEVICE_ID,
  type Delays,
  type Rig,
  loadListener,
  read,
} from "./helpers/listener-rig-test-helpers.ts";

const MAIN = "live_set master_track";
const RETURN = "live_set return_tracks 0";
const GROUP = "live_set tracks 1";
const RACK = "live_set tracks 0 devices 1 chains 0";

// Track 0 has a rack after its first device; track 1 is a group of 2 and 3;
// track 4 has the longest delay of all.
const SET: Omit<Delays, "devicePath"> = {
  latencies: {
    "live_set tracks 0": [10, 20, 40],
    [RACK]: [3, 5, 7],
    [GROUP]: [100, 200],
    "live_set tracks 2": [1000],
    "live_set tracks 3": [500, 1500],
    "live_set tracks 4": [5000],
    [RETURN]: [30, 60],
    [MAIN]: [1, 2, 4],
  },
  groups: { "live_set tracks 2": GROUP, "live_set tracks 3": GROUP },
};

function placed(devicePath: string, set = SET): Rig {
  const track = devicePath.split(" devices ")[0] as string;

  return loadListener({}, track, [], true, { ...set, devicePath });
}

describe("the delay the listener allows for", () => {
  it.each([
    ["nothing before it", "live_set tracks 0 devices 0", 0],
    ["the devices before it", "live_set tracks 0 devices 2", 30],
    ["those before the rack it is in too", `${RACK} devices 2`, 10 + 3 + 5],
    ["the slowest track of its group", `${GROUP} devices 1`, 2000 + 100],
    ["the slowest track, on a return", `${RETURN} devices 1`, 5000 + 30],
    ["the slowest track or return, on main", `${MAIN} devices 3`, 5090 + 7],
  ])("is %s", (_, path, samples) => {
    expect(placed(path).sent.late).toBe(samples);
  });

  it("goes by the group's total when a group is the slowest", () => {
    const latencies = { ...SET.latencies, "live_set tracks 4": [0] };
    const rig = placed(`${RETURN} devices 0`, { ...SET, latencies });

    expect(rig.sent.late).toBe(2000 + 300);
  });

  it("counts the slowest chain of a rack, which itself says 0", () => {
    const drums = "live_set tracks 4";
    const latencies = {
      ...SET.latencies,
      [drums]: [0, 9],
      [`${drums} devices 0 chains 0`]: [200, 0],
      // A rack in the rack.
      [`${drums} devices 0 chains 0 devices 1 chains 0`]: [6000, 64],
      [`${drums} devices 0 chains 1`]: [100],
    };
    const set = { ...SET, latencies };

    expect(placed(`${drums} devices 1`, set).sent.late).toBe(6264);
    expect(placed(`${RETURN} devices 0`, set).sent.late).toBe(6264 + 9);
  });

  it("is never more than gen~ has room for", () => {
    const latencies = { "live_set tracks 0": [200_000, 0] };
    const rig = placed("live_set tracks 0 devices 1", { ...SET, latencies });

    expect(rig.sent.late).toBe(96_000);
  });

  it("is looked up again when a play starts, and at a read", () => {
    const latencies = { ...SET.latencies };
    const rig = placed("live_set tracks 0 devices 1", { ...SET, latencies });

    latencies["live_set tracks 0"] = [70, 0];
    rig.playing(true);
    expect(rig.sent.late).toBe(70);

    latencies["live_set tracks 0"] = [90, 0];
    read(rig);
    expect(rig.sent.late).toBe(90);

    rig.playing(false);
    latencies["live_set tracks 0"] = [30, 0];
    rig.ask({ deviceId: DEVICE_ID, op: "listener_info" });
    expect(rig.sent.late).toBe(30);
  });
});

describe("the pieces gen~ is told to cut a quarter note into", () => {
  it.each([
    [4, 4, 1],
    [2, 2, 1],
    [7, 8, 2],
    [5, 16, 4],
  ])(
    "fit a bar of %i/%i",
    (signature_numerator, signature_denominator, div) => {
      const rig = loadListener({ signature_numerator, signature_denominator });

      expect(rig.sent.div).toBe(div);
    },
  );
});

describe("listener timing behind latency", () => {
  it.each([4410, 33_000])(
    "files nothing with the song of before once the device is back on, behind %i samples",
    (latency) => {
      const listener = clockedListener({ ...SONG, latency });

      listener.play({ startMs: 1000, endMs: 17_000, fromBeats: 0 });
      listener.deviceOn(6200, false);
      listener.deviceOn(13_350, true);
      listener.runTo(19_000);

      const filed = listener.filed();

      expect(filed.map(({ bar }) => bar + 1)).toStrictEqual(
        expect.arrayContaining([1, 2, 8]),
      );

      for (const bar of filed) {
        expect(wrongLevel(bar, levelOf(bar.bar))).toBeNull();
      }
    },
  );

  it("files nothing behind more latency than it has room for", () => {
    const listener = clockedListener({ ...SONG, latency: 97_000 });

    listener.play({ startMs: 1000, endMs: 9000, fromBeats: 0 });
    listener.runTo(12_000);

    expect(listener.filed()).toStrictEqual([]);
  });

  it("keeps what a play filed when the latency ahead grows after it", () => {
    const setup = { ...SONG, latency: 0 };
    const listener = clockedListener(setup);

    listener.play({ startMs: 1000, endMs: 5000, fromBeats: 0 });
    listener.runTo(5400);
    setup.latency = 48_000;
    // This looks the latency up.
    listener.ask({ deviceId: DEVICE_ID, op: "listener_info" });
    listener.runTo(8000);

    expect(wrongLevel(barOf(listener, 2), levelOf(1))).toBeNull();
    expect(barOf(listener, 2)?.seconds).toBeCloseTo(2, 2);
  });

  describe("when the latency ahead changes elsewhere in the Set", () => {
    it("leaves out the first bar of the next play, which lacks its downbeat", () => {
      const setup = { ...SONG, latency: 0 };
      const listener = clockedListener(setup);

      setup.latency = 4410;
      listener.play({ startMs: 1000, endMs: 7000, fromBeats: 0 });
      listener.runTo(8000);
      expect(listener.filed().map(({ bar }) => bar)).toStrictEqual([1, 2]);

      listener.play({ startMs: 9000, endMs: 15_000, fromBeats: 0 });
      listener.runTo(16_000);

      for (const bar of [0, 1, 2]) {
        expect(wrongLevel(barOf(listener, bar + 1), levelOf(bar))).toBeNull();
      }
    });

    it("leaves out no bar of the play after one that was too short to file", () => {
      const setup = { ...SONG, latency: 0 };
      const listener = clockedListener(setup);

      setup.latency = 4410;
      listener.play({ startMs: 1000, endMs: 1020, fromBeats: 0 });
      listener.runTo(2000);
      listener.play({ startMs: 3000, endMs: 5000, fromBeats: 0 });
      listener.runTo(6000);

      expect(wrongLevel(barOf(listener, 1), levelOf(0))).toBeNull();
    });

    it("lets no older reading stand in for the bar it leaves out", () => {
      const setup = { ...SONG, latency: 0 };
      const listener = clockedListener(setup);

      listener.play({ startMs: 1000, endMs: 5000, fromBeats: 0 });
      listener.runTo(6000);
      setup.latency = 1024;
      listener.play({ startMs: 7000, endMs: 11_000, fromBeats: 0 });
      listener.runTo(12_000);

      expect(listener.filed().map(({ bar }) => bar)).toStrictEqual([1]);
      expect(barOf(listener, 2)?.heardAt).toBeGreaterThan(10_000);
    });

    it("lets no older reading stand in for a play it lost all of", () => {
      const setup = { ...SONG, latency: 0 };
      const listener = clockedListener(setup);

      listener.play({ startMs: 1000, endMs: 5000, fromBeats: 0 });
      listener.runTo(6000);
      setup.latency = 30_000;
      listener.play({ startMs: 7000, endMs: 7500, fromBeats: 0 });
      listener.runTo(9000);

      expect(listener.filed().map(({ bar }) => bar)).toStrictEqual([1]);
    });

    it("lets no older reading stand in for the last bar when asked right after a stop", () => {
      // A fast song has fewer samples to work out, which is the slow part.
      const setup = { ...SONG, tempo: 240, latency: 0 };
      const listener = clockedListener(setup);

      listener.play({ startMs: 1000, endMs: 4000, fromBeats: 0 });
      listener.runTo(4500);
      listener.play({ startMs: 5000, endMs: 8000, fromBeats: 0 });
      listener.runTo(6500);
      setup.latency = 4410;
      listener.runTo(8028);
      listener.ask({ deviceId: DEVICE_ID, op: "listener_read" });
      listener.runTo(9000);

      expect(listener.filed()).toStrictEqual([]);
    });

    it.each([
      ["asked right after a stop", 0, 9010],
      ["played again right after a stop", 9010, 0],
    ])("forgets the bars of a play it changed in when %s", (_, again, ask) => {
      const setup = { ...SONG, latency: 0 };
      const listener = clockedListener(setup);

      listener.play({ startMs: 1000, endMs: 9000, fromBeats: 0 });

      if (again > 0) {
        listener.play({ startMs: again, endMs: again + 4000, fromBeats: 40 });
      }

      listener.runTo(3500);
      setup.latency = 4410;

      let answer: Record<string, unknown> | null = null;

      if (ask > 0) {
        // Once the stop is reported, before gen~ is seen to have heard it.
        listener.runTo(ask + 18);
        answer = listener.ask({ deviceId: DEVICE_ID, op: "listener_read" });
      }

      // Nor does the answer have them.
      expect(answer?.allBars ?? "").toBe("");
      listener.runTo(15_000);

      for (const bar of listener.filed()) {
        expect(wrongLevel(bar, levelOf(bar.bar))).toBeNull();
      }

      expect(listener.filed().filter(({ bar }) => bar < 4)).toStrictEqual([]);
    });

    it("forgets the bars of a play it changed in", () => {
      const setup = { ...SONG, latency: 0 };
      const listener = clockedListener(setup);

      listener.play({ startMs: 1000, endMs: 5000, fromBeats: 0 });
      listener.runTo(6000);
      listener.play({ startMs: 7000, endMs: 15_000, fromBeats: 8 });
      listener.runTo(10_000);
      setup.latency = 1024;
      listener.runTo(16_000);

      // Those of the play before it stand.
      expect(listener.filed().map(({ bar }) => bar)).toStrictEqual([0, 1]);
    });

    it("reads the bars right from the next one on, when asked while it plays", () => {
      const setup = { ...SONG, latency: 0 };
      const listener = clockedListener(setup);

      listener.play({ startMs: 1000, endMs: 13_000, fromBeats: 0 });
      listener.runTo(5700);
      setup.latency = 4410;
      listener.runTo(6200);
      listener.ask({ deviceId: DEVICE_ID, op: "listener_read" });
      listener.runTo(14_000);

      const filed = listener.filed();

      expect(filed.map(({ bar }) => bar)).toStrictEqual([3, 4, 5]);

      for (const bar of filed) {
        expect(wrongLevel(bar, levelOf(bar.bar))).toBeNull();
      }
    });
  });

  it("waits for a play shorter than the latency ahead", () => {
    const listener = clockedListener({ ...SONG, latency: 33_000 });

    listener.play({ startMs: 1000, endMs: 1500, fromBeats: 0 });
    listener.runTo(1700);
    expect(listener.ask({ op: "listener_status" })).toStrictEqual(
      expect.objectContaining({ playing: false, filing: true }),
    );

    listener.runTo(2600);
    expect(listener.filed().map(({ bar }) => bar)).toStrictEqual([0]);
  });
});
