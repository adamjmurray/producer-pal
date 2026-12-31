// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import {
  DEVICE_ID,
  type Rig,
  loadListener,
  oneSecond,
  read,
  withSlices,
} from "./helpers/listener-rig-test-helpers.ts";

const everyBand = (value: number): Record<string, number> =>
  Object.fromEntries(
    ["sub", "bass", "lmid", "mid", "pres", "bril", "air"].map((b) => [
      b,
      value,
    ]),
  );

describe("listener.js", () => {
  describe("filters still ringing from a loud bar", () => {
    function silentAfterLoud(peak: number): Record<string, unknown> {
      const rig = loadListener();
      // What the filters and slices hold on to; the samples themselves are 0.
      const sums = oneSecond(0.01, 0.5);

      sums.splice(1, 3, ...[2, 2, 2].map((x) => x * peak ** 2 * 48_000));
      sums.splice(4, 1, peak);
      sums.splice(128, 10, ...Array.from({ length: 10 }, () => peak));
      rig.playing(true);
      rig.setSums(sums);
      rig.at(4);

      return read(rig);
    }

    it("reads a silent bar as silent in every figure", () => {
      const heard = silentAfterLoud(0);

      expect(heard).toStrictEqual(
        expect.objectContaining({
          peak: -200,
          lufs: -200,
          absBands: everyBand(-200),
          width: { lo: "silent", mid: "silent", hi: "silent" },
        }),
      );
    });

    it("leaves the bands that don't ring as they are", () => {
      const rig = loadListener();
      const sums = oneSecond(0.0001, 0.05);

      // Sub rings from the bar before, far over what this bar holds; air is all
      // there is in it.
      sums.splice(8, 7, 480, 0, 0, 0, 0, 0, 4.7);
      rig.playing(true);
      rig.setSums(sums);
      rig.at(4);

      const bands = read(rig).absBands as Record<string, number>;

      expect(bands.air).toBe(-40.1);
      expect(bands.sub).toBe(-40);
    });

    it("reads a quiet bar no louder than its own samples allow", () => {
      const heard = silentAfterLoud(0.001);
      const bands = heard.absBands as Record<string, number>;

      expect(heard.lufs as number).toBeLessThan(-52);
      expect(Math.max(...Object.values(bands))).toBeLessThan(-55);
    });
  });

  it("reads a band whose L and R cancel far above any real side/mid", () => {
    const rig = loadListener();
    const sums = oneSecond(0.01, 0.5);

    // Low band: no mid, all side.
    sums.splice(15, 2, 0, 0.01 * 48000);
    rig.playing(true);
    rig.setSums(sums);
    rig.at(4);

    const width = read(rig).width as Record<string, number | null>;

    expect(width.lo).toBeGreaterThan(100);
  });

  it("splits a band into left and right from its mid, side and mid x side", () => {
    const rig = loadListener();
    const sums = oneSecond(0.01, 0.5);
    const p = (0.01 * 48000) / 7;

    // Presence: left only, so mid = side = mid x side = a quarter of left.
    sums.splice(12, 1, p / 4);
    sums.splice(28, 1, p / 4);
    sums.splice(35, 1, p / 4);
    // Brilliance: as loud on both sides, half correlated.
    sums.splice(13, 1, (p * 3) / 4);
    sums.splice(29, 1, p / 4);
    rig.playing(true);
    rig.setSums(sums);
    rig.at(4);

    const answer = read(rig);

    expect(answer.bandsL).toStrictEqual(
      expect.objectContaining({ pres: -28.5, bril: -28.5 }),
    );
    expect(answer.bandsR).toStrictEqual(
      expect.objectContaining({ pres: -200, bril: -28.5 }),
    );
    expect(answer.bandCorr).toStrictEqual(
      expect.objectContaining({ pres: 1, bril: 0.5 }),
    );
  });

  describe("band levels", () => {
    // Sloped, so tilt has something to read.
    const LEVELS = [7, 6, 5, 4, 3, 2, 1].map((x) => x * 48);
    const NONE = LEVELS.map(() => 0);

    function bandsOf(mid: number[], side: number[]): Record<string, unknown> {
      const rig = loadListener();
      // Loud enough to hold those bands.
      const sums = oneSecond(0.03, 0.5);

      sums.splice(8, 7, ...mid);
      sums.splice(24, 7, ...side);
      rig.playing(true);
      rig.setSums(sums);
      rig.at(4);

      const { absBands, bands, tilt } = read(rig);

      return { absBands, bands, tilt };
    }

    it("reads a mono source at its mid level", () => {
      expect(bandsOf(LEVELS, NONE).absBands).toStrictEqual({
        sub: -21.5,
        bass: -22.2,
        lmid: -23,
        mid: -24,
        pres: -25.2,
        bril: -27,
        air: -30,
      });
    });

    it("reads a source with one side's polarity flipped as loud as unflipped", () => {
      const flipped = bandsOf(NONE, LEVELS);

      expect(flipped).toStrictEqual(bandsOf(LEVELS, NONE));
      expect(flipped.tilt).not.toBe(0);
    });

    it("adds the side of a wide source, in tilt and relative levels too", () => {
      // Air is as loud in the side as in the mid, the rest is mono.
      const wide = bandsOf(LEVELS, NONE.with(6, 48));
      const mono = bandsOf(LEVELS, NONE);

      expect(wide.absBands).toStrictEqual({
        ...(mono.absBands as Record<string, number>),
        air: -27,
      });
      expect((wide.bands as Record<string, number>).air).toBe(-11.6);
      expect(wide.tilt as number).toBeGreaterThan(mono.tilt as number);
    });
  });

  it("calls a band with nothing in it silent, not mono", () => {
    const rig = loadListener();
    const sums = oneSecond(0.01, 0.5);

    // High band: no mid, no side, and a filter tail far below hearing.
    sums.splice(19, 2, 1e-12 * 48000, 0);
    rig.playing(true);
    rig.setSums(sums);
    rig.at(4);

    expect(read(rig).width).toStrictEqual({
      lo: null,
      mid: null,
      hi: "silent",
    });
  });

  it("answers only its own device, only for listener_read and listener_info", () => {
    const rig = loadListener();

    expect(rig.ask({ deviceId: "7", op: "listener_read" })).toBeNull();
    expect(rig.ask({ deviceId: "7", op: "listener_info" })).toBeNull();
    expect(rig.ask({ deviceId: DEVICE_ID, op: "info" })).toBeNull();
    expect(rig.ask({}, "not json")).toBeNull();
    expect(read(rig)).toStrictEqual({
      success: true,
      listener: true,
      range: [1, 1],
      measuredBars: "",
      allBars: "",
      slots: [],
    });
  });

  it("files a bar's sums when the playhead leaves it, and reads them back", () => {
    const rig = loadListener();

    rig.playing(true);
    rig.setSums(oneSecond(0.01, 0.5));
    rig.at(4);

    expect(read(rig)).toStrictEqual({
      success: true,
      listener: true,
      range: [1, 1],
      measuredBars: "1",
      allBars: "1",
      latestBars: "1",
      slots: [],
      seconds: 1,
      // A 4/4 bar at 120 BPM lasts 2 s; it heard half.
      fullSeconds: 2,
      firstHeardAt: 1000,
      lastHeardAt: 1000,
      peak: -6,
      lufs: -17.7,
      lufsSpread: [-17.7, -17.7, -17.7],
      spike: 14,
      crest: 14,
      corr: 1,
      lowCorr: 1,
      width: { lo: null, mid: null, hi: -20 },
      absBands: {
        sub: -28.5,
        bass: -28.5,
        lmid: -28.5,
        mid: -28.5,
        pres: -28.5,
        bril: -28.5,
        air: -28.5,
      },
      bands: {
        sub: -8.5,
        bass: -8.5,
        lmid: -8.5,
        mid: -8.5,
        pres: -8.5,
        bril: -8.5,
        air: -8.5,
      },
      bandsL: everyBand(-28.5),
      bandsR: everyBand(-28.5),
      bandCorr: everyBand(1),
      tilt: expect.any(Number),
      clipped: 0,
      above: [0, 0, 0, 0, 0, 0, 0, 0],
    });
  });

  it("discards what played before the transport started", () => {
    const rig = loadListener();

    rig.setSums(oneSecond(0.01, 0.5));
    rig.playing(true);

    expect(read(rig).allBars).toBe("");
  });

  // A bar at the rig's 120 BPM is 2 s, or 96000 samples; a beat is 24000.
  it.each([
    ["drops a bar it heard less than an eighth of", 11_000, ""],
    ["files a bar it heard one beat of, less what a play loses", 16_000, "1"],
  ])("%s", (_, samples, allBars) => {
    const rig = loadListener();

    rig.playing(true);
    rig.setSums(oneSecond(0.01, 0.5).with(0, samples));
    rig.at(4);

    expect(read(rig).allBars).toBe(allBars);
  });

  it("files the bar it stopped in", () => {
    const rig = loadListener({ current_song_time: 8 });

    rig.playing(true);
    rig.setSums(oneSecond(0.01, 0.5));
    rig.playing(false);

    expect(read(rig).allBars).toBe("3");
  });

  it("files a stopped bar only once gen~ has heard the stop", () => {
    const rig = loadListener();

    rig.playing(true);
    rig.setSums(oneSecond(0.01, 0.5));
    rig.holdReads();
    rig.playing(false);
    rig.elapseOnce();
    expect(rig.ask({ op: "listener_status" })).toStrictEqual(
      expect.objectContaining({ playing: false, filing: true }),
    );

    rig.elapse();
    expect(read(rig).allBars).toBe("1");
  });

  it("keeps two plays apart when the second starts before the first is filed", () => {
    const rig = loadListener();

    rig.playing(true);
    rig.holdReads();
    rig.setSums(oneSecond(0.01, 0.5));
    rig.playing(false);
    rig.at(8);
    rig.playing(true);
    rig.elapse();
    rig.setSums(oneSecond(0.04, 0.8));
    rig.at(12);

    expect(read(rig).allBars).toBe("1, 3");
    expect(read(rig, { from: 1, to: 1 }).peak).toBe(-6);
    expect(read(rig, { from: 3, to: 3 }).peak).toBe(-1.9);
  });

  it("dates a bar when it ended, and by the tempo then, not when its sums arrive", () => {
    const rig = loadListener();

    rig.playing(true);
    rig.setSums(oneSecond(0.01, 0.5));
    rig.holdReads();
    rig.clock(5000);
    rig.at(2);
    rig.playing(false);
    // Before the sums arrive, a change lands and the tempo doubles.
    rig.clock(5080);
    rig.tempo(240);
    rig.elapse();

    expect(read(rig)).toStrictEqual(
      expect.objectContaining({ lastHeardAt: 5000, fullSeconds: 2 }),
    );
  });

  it.each([
    [12, 8, 0.2],
    [9, 8, 0.2],
    [7, 8, 0.2],
    [4, 4, 0.45],
  ])(
    "lets one beat of %i/%i at 120 BPM replace a whole bar",
    (signature_numerator, signature_denominator, seconds) => {
      const rig = loadListener({ signature_numerator, signature_denominator });
      const bar = (signature_numerator * 2) / signature_denominator;

      rig.playing(true);
      rig.setSums(oneSecond(0.01, 0.5).with(0, 48_000 * bar));
      rig.playing(false);
      rig.playing(true);
      rig.setSums(oneSecond(0.04, 0.8).with(0, 48_000 * seconds));
      rig.playing(false);

      expect(read(rig).peak).toBe(-1.9);
    },
  );

  it("says it is busy from a start until the last bar is filed", () => {
    const rig = loadListener();
    const status = (): unknown => rig.ask({ op: "listener_status" });
    const idle = {
      success: true,
      listener: true,
      playing: false,
      filing: false,
    };

    expect(status()).toStrictEqual(idle);
    rig.playing(true);
    expect(status()).toStrictEqual({ ...idle, playing: true });

    rig.setSums(oneSecond(0.01, 0.5));
    rig.holdReads();
    rig.playing(false);
    expect(status()).toStrictEqual({ ...idle, filing: true });
    // It has looked once, and gen~ was still running.
    rig.elapseOnce();
    expect(status()).toStrictEqual({ ...idle, filing: true });
    rig.elapse();
    expect(status()).toStrictEqual(idle);
    expect(read(rig).allBars).toBe("1");
  });

  it("keeps a bar in a fast x/8 meter when a late stop runs a little into it", () => {
    const rig = loadListener({
      signature_numerator: 6,
      signature_denominator: 8,
      tempo: 180,
    });

    rig.playing(true);
    rig.setSums(oneSecond(0.01, 0.5));
    rig.playing(false);
    rig.playing(true);
    rig.setSums(oneSecond(0.04, 0.8).with(0, 48_000 * 0.14));
    rig.playing(false);

    expect(read(rig).peak).toBe(-6);
  });

  it("files a bar whose stop lands a little past its end", () => {
    const rig = loadListener();

    rig.holdReads();
    rig.playing(true);
    rig.elapse();
    rig.setSums(oneSecond(0.01, 0.5));
    rig.at(4);
    // A stop at endTime lands a few ms into the next bar.
    rig.setSums(oneSecond(0.01, 0.5).with(0, 480));
    rig.playing(false);
    rig.elapse();

    expect(read(rig)).toStrictEqual(
      expect.objectContaining({ allBars: "1", seconds: 1 }),
    );
  });

  it("says when the oldest and newest of the bars read were heard", () => {
    const rig = loadListener();

    rig.playing(true);
    rig.setSums(oneSecond(0.01, 0.5));
    rig.clock(5000);
    rig.at(4);
    rig.clock(7000);
    rig.at(8);

    expect(read(rig, { from: 1, to: 2 })).toStrictEqual(
      expect.objectContaining({ firstHeardAt: 5000, lastHeardAt: 7000 }),
    );
  });

  describe("Session clips", () => {
    // Each change lands on a bar line: bar 1 slot 0, bar 2 slot 2, bars 3-4
    // slot 0 again, bars 5-6 no clip.
    function threeLaunches(): Rig {
      const rig = loadListener();

      rig.setSums(oneSecond(0.01, 0.5));
      rig.slot(0);
      rig.playing(true);

      for (const [bar, slot] of [0, 2, 0, 0, -1].entries()) {
        rig.slot(slot);
        rig.at((bar + 1) * 4);
      }

      rig.at(24);

      return rig;
    }

    it("reads a slot's latest run of bars, and lists the slots heard", () => {
      const rig = threeLaunches();

      expect(read(rig, { slot: 0 })).toStrictEqual(
        expect.objectContaining({
          range: [3, 4],
          measuredBars: "3-4",
          allBars: "1-6",
          slots: [0, 2],
          slot: 0,
          seconds: 2,
        }),
      );
      expect(read(rig, { slot: 2 })).toStrictEqual(
        expect.objectContaining({ range: [2, 2], measuredBars: "2" }),
      );
    });

    it("names no bars for a slot it never heard", () => {
      expect(read(threeLaunches(), { slot: 5 })).toStrictEqual(
        expect.objectContaining({ range: [1, 1], measuredBars: "", slot: 5 }),
      );
    });

    it("leaves out a bar whose slot changed mid-bar, not at a bar line", () => {
      const rig = loadListener();

      rig.setSums(oneSecond(0.01, 0.5));
      rig.slot(0);
      rig.playing(true);
      rig.at(2); // half way through bar 1: bar 1 is mixed
      rig.slot(1);
      rig.at(3.8); // just before bar 2's line: the change is bar 2's
      rig.slot(2);
      rig.at(4);
      rig.at(8);

      expect(read(rig, { slot: 2 })).toStrictEqual(
        expect.objectContaining({ measuredBars: "2", slots: [2] }),
      );
      expect(read(rig, { slot: 1 })).toStrictEqual(
        expect.objectContaining({ measuredBars: "" }),
      );
    });

    it("follows the device to its track, from create-device's temp track", () => {
      const rig = loadListener({}, "live_set tracks 7");

      rig.setSums(oneSecond(0.01, 0.5));
      rig.move("live_set tracks 5", 0);
      rig.playing(true);
      rig.at(4);
      rig.at(8);

      expect(read(rig, { slot: 0 })).toStrictEqual(
        expect.objectContaining({ measuredBars: "1-2", slots: [0] }),
      );
    });

    it("picks up a track change at the next bar line", () => {
      const rig = loadListener();

      rig.setSums(oneSecond(0.01, 0.5));
      rig.slot(1);
      rig.playing(true);
      rig.at(2);
      rig.move("live_set tracks 3", 2);
      rig.at(4);
      rig.at(8);
      rig.at(12);

      expect(read(rig, { slot: 1 })).toStrictEqual(
        expect.objectContaining({ measuredBars: "", slots: [2] }),
      );
      expect(read(rig, { slot: 2 })).toStrictEqual(
        expect.objectContaining({ measuredBars: "3" }),
      );
    });

    it("gives a bar the slot of its own play, not of one that stopped as it began", () => {
      const rig = loadListener();

      rig.setSums(oneSecond(0.01, 0.5));
      rig.slot(0);
      rig.playing(true);
      rig.at(4);
      rig.at(8);
      // Live says bar 3 began and ended, and gen~ heard none of it.
      rig.say(12);
      rig.say(8);
      rig.playing(false);

      rig.slot(1);
      rig.playing(true);
      rig.at(12);

      expect(read(rig, { slot: 1 }).measuredBars).toBe("3");
      expect(read(rig, { slot: 0 }).measuredBars).toBe("1-2");
    });

    it("gives a bar it played while Live was stuck to no slot", () => {
      const rig = loadListener();

      rig.setSums(oneSecond(0.01, 0.5));
      rig.slot(0);
      rig.playing(true);
      // Slot 1 starts at bar 2 or 3: Live says so only after bar 3.
      rig.hear(4);
      rig.hear(8);
      rig.hear(12);
      rig.slot(1);
      rig.say(12.1);
      rig.at(16);

      expect(read(rig, { slot: 0 }).measuredBars).toBe("1");
      expect(read(rig, { slot: 1 }).measuredBars).toBe("4");
      expect(read(rig).allBars).toBe("1-4");
    });

    it("watches slots only on a regular track", () => {
      const rig = loadListener({}, "live_set master_track");

      rig.setSums(oneSecond(0.01, 0.5));
      rig.slot(0);
      rig.playing(true);
      rig.at(4);

      expect(read(rig, { slot: 0 })).toStrictEqual(
        expect.objectContaining({ measuredBars: "", slots: [] }),
      );
    });
  });

  it("adds bars up, taking the loudest peak", () => {
    const rig = loadListener();

    rig.playing(true);
    rig.setSums(oneSecond(0.01, 0.5));
    rig.at(4);
    rig.setSums(oneSecond(0.01, 0.25));
    rig.at(8);

    expect(read(rig, { from: 1, to: 2 })).toStrictEqual(
      expect.objectContaining({
        measuredBars: "1-2",
        seconds: 2,
        fullSeconds: 4,
        peak: -6,
        lufs: -17.7,
      }),
    );
  });

  // Bars 1-2 at the first power, bar 3 at the second.
  function loudThenQuiet(quiet: number): Rig {
    const rig = loadListener();

    rig.playing(true);
    rig.setSums(oneSecond(0.01, 0.5));
    rig.at(4);
    rig.at(8);
    rig.setSums(oneSecond(quiet, 0.5));
    rig.at(12);

    return rig;
  }

  it("leaves a stretch far quieter than the rest out of the loudness", () => {
    const rig = loudThenQuiet(0.0001);

    // Bars 1-2, and the windows that run on into bar 3.
    expect(read(rig, { from: 1, to: 3 }).lufs).toBe(-18);
    // On its own the quiet bar is the loudness.
    expect(read(rig, { from: 3, to: 3 }).lufs).toBe(-37.7);
  });

  it("reads a part that plays half of each bar near its playing loudness", () => {
    const rig = loadListener();
    const half = [...Array.from({ length: 5 }, () => 0.02), 0, 0, 0, 0, 0];

    rig.playing(true);
    rig.setSums(withSlices(oneSecond(0.005, 0.5), half));
    rig.at(4);

    // -17.7 while it plays; -20.7 averaged over the bar.
    expect(read(rig).lufs).toBe(-19.2);
  });

  it("reads a bar with no whole window as one window", () => {
    const rig = loadListener();

    rig.playing(true);
    rig.setSums(withSlices(oneSecond(0.01, 0.5), [0.02, 0.02]));
    rig.at(4);

    expect(read(rig).lufs).toBe(-17.7);
  });

  it("averages in a bar within 10 LU of the rest", () => {
    const rig = loudThenQuiet(0.0025);

    expect(read(rig, { from: 1, to: 3 }).lufs).toBe(-18.9);
  });

  it("reads silence as the loudness of every bar", () => {
    const rig = loadListener();

    rig.playing(true);
    rig.setSums(oneSecond(1e-9, 1e-4));
    rig.at(4);

    expect(read(rig).lufs).toBe(-87.7);
  });

  it("reads only the bars asked for, and says which of them it has", () => {
    const rig = loadListener();

    rig.playing(true);
    rig.setSums(oneSecond(0.01, 0.5));
    rig.at(4);
    rig.at(12);
    rig.at(16);

    expect(read(rig, { from: 2, to: 5 })).toStrictEqual(
      expect.objectContaining({
        range: [2, 5],
        measuredBars: "2, 4",
        allBars: "1-2, 4",
      }),
    );
    expect(read(rig, { from: 3 })).toStrictEqual(
      expect.objectContaining({
        range: [3, 4],
        measuredBars: "4",
      }),
    );
  });

  // Plays bar 1, goes back, and plays it again with the replay's sums.
  function replayBar1(replay: number[]): Rig {
    const rig = loadListener();

    rig.playing(true);
    rig.setSums(oneSecond(0.01, 0.5));
    rig.at(4);
    rig.at(0);
    rig.setSums(replay);
    rig.at(4);

    return rig;
  }

  it("keeps a bar when a replay catches only a sliver of it", () => {
    const rig = replayBar1(oneSecond(0.01, 0.5).with(0, 1000));

    expect(read(rig, { from: 1, to: 1 })).toStrictEqual(
      expect.objectContaining({ seconds: 1 }),
    );
  });

  it("lets a full replay of a bar replace it", () => {
    const rig = replayBar1(oneSecond(0.0001, 0.5));

    expect(read(rig, { from: 1, to: 1 })).toStrictEqual(
      expect.objectContaining({ lufs: -37.7 }),
    );
  });

  it("counts bars in the Set's time signature", () => {
    const rig = loadListener({ signature_numerator: 3 });

    rig.playing(true);
    rig.setSums(oneSecond(0.01, 0.5));
    rig.at(3);

    expect(read(rig).allBars).toBe("1");
  });
});
