// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import {
  type Rig,
  loadListener,
  oneSecond,
  read,
} from "./helpers/listener-rig-test-helpers.ts";

const BAR_MS = 2000;

describe("listener.js launches and passes", () => {
  describe("the latest run of a slot", () => {
    // Slot 0 plays bars 11-14 (index 10-13), the transport stops, and it
    // plays again from bar 1 after a mix change.
    function restarted(): Rig {
      const rig = loadListener({ current_song_time: 40 });

      rig.setSums(oneSecond(0.01, 0.5));
      rig.slot(0);
      rig.clock(10000);
      rig.playing(true);

      for (let bar = 11; bar <= 14; bar++) {
        rig.clock(10000 + (bar - 10) * BAR_MS);
        rig.at(bar * 4);
      }

      rig.playing(false);
      rig.at(0);
      rig.clock(60000);
      rig.playing(true);

      for (let bar = 1; bar <= 2; bar++) {
        rig.clock(60000 + bar * BAR_MS);
        rig.at(bar * 4);
      }

      return rig;
    }

    it("reads the bars heard last, not the highest numbers", () => {
      const rig = restarted();

      expect(read(rig, { slot: 0 })).toStrictEqual(
        expect.objectContaining({
          range: [1, 2],
          measuredBars: "1-2",
          allBars: "1-2, 11-15",
          latestBars: "1-2",
          firstHeardAt: 62000,
          lastHeardAt: 64000,
        }),
      );
    });

    it("keeps adjacent bar numbers from two launches apart", () => {
      const rig = loadListener();

      rig.setSums(oneSecond(0.01, 0.5));
      rig.slot(0);
      rig.clock(1000);
      rig.playing(true);
      rig.at(4);
      rig.at(8);
      rig.playing(false);
      rig.at(8);
      // Minutes later, the clip plays bars 3-4: bar 3 follows bar 2.
      rig.clock(500000);
      rig.playing(true);
      rig.clock(502000);
      rig.at(12);
      rig.clock(504000);
      rig.at(16);

      expect(read(rig, { slot: 0 })).toStrictEqual(
        expect.objectContaining({ measuredBars: "3-4", latestBars: "3-4" }),
      );
    });

    it("joins the bars of one launch heard a bar apart", () => {
      const rig = loadListener();

      rig.setSums(oneSecond(0.01, 0.5));
      rig.slot(0);
      rig.playing(true);

      for (let bar = 1; bar <= 4; bar++) {
        rig.clock(1000 + bar * BAR_MS);
        rig.at(bar * 4);
      }

      expect(read(rig, { slot: 0 })).toStrictEqual(
        expect.objectContaining({ measuredBars: "1-4", latestBars: "1-4" }),
      );
    });

    it("keeps two launches apart when the transport restarts at once", () => {
      const rig = loadListener();
      const partial = oneSecond(0.01, 0.5).with(0, 1000);

      rig.setSums(oneSecond(0.01, 0.5));
      rig.slot(0);
      rig.clock(1000);
      rig.playing(true);
      rig.clock(3000);
      rig.at(4);
      rig.clock(5000);
      rig.at(8);
      // Stopped early in bar 3, which is too little to file.
      rig.setSums(partial);
      rig.clock(5100);
      rig.playing(false);
      rig.at(0);
      // Back from bar 1 half a second later, for one bar.
      rig.clock(5600);
      rig.playing(true);
      rig.setSums(oneSecond(0.01, 0.5));
      rig.clock(7500);
      rig.at(4);
      rig.setSums(partial);
      rig.clock(7600);
      rig.playing(false);

      expect(read(rig, { slot: 0 })).toStrictEqual(
        expect.objectContaining({
          measuredBars: "1",
          latestBars: "1",
          firstHeardAt: 7500,
          lastHeardAt: 7500,
        }),
      );
    });

    it("reads the last stretch when the newest start heard two apart", () => {
      const rig = loadListener();

      rig.setSums(oneSecond(0.01, 0.5));
      rig.playing(true);
      rig.at(4);
      rig.at(8);
      // A jump on to bar 5, leaving too little of bar 3 to file.
      rig.setSums(oneSecond(0.01, 0.5).with(0, 1000));
      rig.at(16);
      rig.setSums(oneSecond(0.01, 0.5));
      rig.at(20);
      rig.at(24);

      expect(read(rig)).toStrictEqual(
        expect.objectContaining({ allBars: "1-2, 5-6", latestBars: "5-6" }),
      );
    });

    it("names the latest bars of the track too, when there are no slots", () => {
      const rig = loadListener({ current_song_time: 40 });

      rig.setSums(oneSecond(0.01, 0.5));
      rig.clock(10000);
      rig.playing(true);
      rig.clock(12000);
      rig.at(44);
      rig.playing(false);
      rig.at(0);
      rig.clock(60000);
      rig.playing(true);
      rig.clock(62000);
      rig.at(4);

      expect(read(rig)).toStrictEqual(
        expect.objectContaining({ allBars: "1, 11-12", latestBars: "1" }),
      );
    });
  });

  describe("a loop over several bars", () => {
    it("stays one run while it plays, mid-pass too", () => {
      // Bars 5-8, three passes and bar 5 of a fourth.
      const rig = loadListener({ current_song_time: 16 });

      rig.setSums(oneSecond(0.01, 0.5));
      rig.playing(true);

      for (let pass = 1; pass <= 3; pass++) {
        rig.clock(1000 + pass * 8000);

        for (const beats of [20, 24, 28, 16]) {
          rig.at(beats);
        }
      }

      rig.at(20);

      expect(read(rig)).toStrictEqual(
        expect.objectContaining({ allBars: "5-8", latestBars: "5-8" }),
      );
    });
  });

  describe("a loop inside one bar", () => {
    // A one-bar arrangement loop: the playhead wraps from just before 4 beats
    // (5.1-6.1) back to 0 and never leaves bar 1.
    function looping(passes: number): Rig {
      const rig = loadListener();

      rig.setSums(oneSecond(0.01, 0.5));
      rig.playing(true);

      for (let pass = 1; pass <= passes; pass++) {
        rig.clock(1000 + pass * BAR_MS);
        rig.at(3.9);
        rig.at(0.1);
      }

      return rig;
    }

    it("is readable while it plays, one pass per read", () => {
      const rig = looping(3);

      expect(read(rig)).toStrictEqual(
        expect.objectContaining({
          measuredBars: "1",
          seconds: 1,
          firstHeardAt: 7000,
          lastHeardAt: 7000,
        }),
      );
    });

    it("stamps each pass when it wraps", () => {
      const rig = looping(1);

      expect(read(rig)).toStrictEqual(
        expect.objectContaining({ allBars: "1", lastHeardAt: 3000 }),
      );

      rig.clock(9000);
      rig.at(3.9);
      rig.at(0.1);

      expect(read(rig)).toStrictEqual(
        expect.objectContaining({ lastHeardAt: 9000 }),
      );
    });

    it("files a loop shorter than a bar that is over an eighth of it", () => {
      const rig = loadListener();

      rig.setSums(oneSecond(0.01, 0.5));
      rig.playing(true);
      rig.at(1.9);
      rig.at(0.1);
      // The pass is over once gen~ writes the next one's first beat.
      rig.at(1.9);
      rig.at(0.1);

      expect(read(rig).allBars).toBe("1");
    });

    it("files each pass under its own slot when gen~ is ahead of Live", () => {
      const rig = loadListener();

      const pass = (): void => {
        rig.hear(3.9);
        rig.hear(0.1);
        rig.say(3.95);
        rig.say(0.02);
      };

      rig.setSums(oneSecond(0.01, 0.5));
      rig.slot(0);
      rig.playing(true);
      pass();
      rig.slot(1);
      expect(read(rig).slots).toStrictEqual([0]);

      pass();
      expect(read(rig).slots).toStrictEqual([1]);
    });

    it("leaves a tiny step back inside a bar alone", () => {
      const rig = loadListener();

      rig.setSums(oneSecond(0.01, 0.5));
      rig.playing(true);
      rig.at(1);
      rig.at(0.95);

      expect(read(rig).allBars).toBe("");

      rig.at(4);

      expect(read(rig).allBars).toBe("1");
    });

    it("still files the bar when the jump back lands in another bar", () => {
      const rig = loadListener();

      rig.setSums(oneSecond(0.01, 0.5));
      rig.playing(true);
      rig.at(4);
      rig.at(8);
      rig.at(0);
      rig.at(4);

      expect(read(rig).allBars).toBe("1-3");
    });
  });

  it("still knows the latest bars after gen~ starts over", () => {
    const rig = loadListener();

    rig.setSums(oneSecond(0.01, 0.5));

    for (let play = 0; play < 3; play++) {
      rig.at(0);
      rig.say(0);
      rig.playing(true);
      rig.at(4);
      rig.at(8);
      rig.playing(false);
    }

    rig.startOver();
    rig.say(32);
    rig.playing(true);
    rig.at(36);
    rig.playing(false);

    expect(read(rig, { from: 40, to: 40 }).latestBars).toMatch(/^9/);
  });
});
