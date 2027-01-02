// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { type SideMid } from "../../../helpers/audio/listener-reading.ts";
import { readOneTrack } from "../../../read-track.ts";
import {
  CLEAN_UP,
  FADER_AFTER,
  BANDS,
  listenerOf,
  NOT_LAST,
  reading,
  setupListenerTracks,
  T0,
} from "./listener-fixtures.ts";

const LINE =
  "bars 1-4 (7.3 s): pk -3 lufs -16 cr 15 | corr 0.8 low 1 | S/M lo -20 mid -10 hi -8 | dBFS sub -30 bass -24 lmid -26 mid -27 pres -30 bril -33 air -36 | tilt -3 | flags none";

const songBars = (range: string): string =>
  `Bars count song time, which runs on while Session clips loop, so read analysisRange "${range}" now.`;

function audioOf(args: Record<string, unknown> = {}): unknown {
  return readOneTrack({ trackIndex: 0, include: ["audio-analysis"], ...args })
    .audioAnalysis;
}

describe("readOneTrack include audio-analysis", () => {
  it("reads every measured bar by default, in one request", () => {
    const heard = setupListenerTracks([
      { path: T0, id: "t0", listener: listenerOf() },
    ]);

    expect(audioOf()).toBe(`${LINE}\n${FADER_AFTER}\n${CLEAN_UP}`);
    expect(heard).toStrictEqual([
      { deviceId: "t0-listener", op: "listener_read" },
    ]);
  });

  it("reads the bars analysisRange names", () => {
    const heard = setupListenerTracks([
      { path: T0, id: "t0", listener: listenerOf() },
    ]);

    expect(audioOf({ analysisRange: "3" })).toMatch(
      /^bar 3 \(7\.3 s\): pk -3 /,
    );
    expect(heard[0]).toStrictEqual(expect.objectContaining({ from: 3, to: 3 }));
  });

  it("says when devices sit after the listener", () => {
    setupListenerTracks([
      { path: T0, id: "t0", listener: listenerOf(), deviceAfter: true },
    ]);

    expect(audioOf()).toBe(`${LINE}\n${NOT_LAST}\n${FADER_AFTER}\n${CLEAN_UP}`);
  });

  it("asks a Max effect that isn't a listener, and moves on when it stays silent", () => {
    const heard = setupListenerTracks([
      {
        path: T0,
        id: "t0",
        listener: listenerOf(),
        otherMaxEffect: true,
        nativeDevice: true,
      },
    ]);

    expect(audioOf()).toBe(`${LINE}\n${FADER_AFTER}\n${CLEAN_UP}`);
    expect(heard.map((request) => request.deviceId)).toStrictEqual([
      "t0-other",
      "t0-listener",
    ]);
  });

  it("says how to add a listener when the track has none", () => {
    setupListenerTracks([{ path: T0, id: "t0", otherMaxEffect: true }]);

    expect(audioOf()).toBe(
      'No listener on this track. Each listener costs CPU while Live plays, so ask the user before adding one, last in the chain: ppal-create-device deviceName="PPal Listener" path="<track path>/d+". Then play the bars to measure (ppal-playback play-arrangement with endTime; Session clip/scene: endAfter).',
    );
  });

  describe("for a caller without ppal-playback", () => {
    // It can't play the bars itself, so every hint sends it to the user.
    const audio = (): unknown =>
      readOneTrack(
        { trackIndex: 0, include: ["audio-analysis"], analysisRange: "9" },
        { playbackAvailable: false },
      ).audioAnalysis;

    it("asks the user to play, with no listener", () => {
      setupListenerTracks([{ path: T0, id: "t0", otherMaxEffect: true }]);

      expect(audio()).toMatch(
        /path="<track path>\/d\+"\. Then ask the user to play the bars to measure\.$/,
      );
    });

    it("asks the user to play, with nothing measured", () => {
      setupListenerTracks([
        {
          path: T0,
          id: "t0",
          listener: () => ({
            success: true,
            listener: true,
            range: [9, 9],
            measuredBars: "",
            allBars: "",
          }),
        },
      ]);

      expect(audio()).toMatch(
        /^Listener has measured nothing yet: it records whenever the transport runs\. Ask the user to play the bars to measure, then read again\.$/m,
      );
    });
  });

  it("says to play the track when the listener has measured nothing", () => {
    setupListenerTracks([
      {
        path: T0,
        id: "t0",
        listener: () => ({
          success: true,
          listener: true,
          range: [1, 1],
          measuredBars: "",
          allBars: "",
        }),
      },
    ]);

    expect(audioOf()).toMatch(
      /^Listener has measured nothing yet: it records whenever the transport runs\. Play the bars to measure \(ppal-playback play-arrangement with endTime/,
    );
  });

  it("says the listener moved when every bar it has is another track's", () => {
    setupListenerTracks([
      {
        path: T0,
        id: "t0",
        listener: () => ({
          success: true,
          listener: true,
          range: [1, 1],
          measuredBars: "",
          allBars: "",
          moved: true,
        }),
      },
    ]);

    expect(audioOf()).toMatch(
      /^Listener has measured nothing since it moved here: it records whenever the transport runs\. Play the bars to measure/,
    );
  });

  it("names the bars it has numbers for when they don't cover the range", () => {
    setupListenerTracks([
      { path: T0, id: "t0", listener: listenerOf({ measuredBars: "1-2" }) },
    ]);

    expect(audioOf({ analysisRange: "1-8" })).toMatch(
      /^bars 1-8 \(measured 1-2, 7\.3 s\): /,
    );
  });

  // A bar heard from a quarter of the way in counts, so say it was partial.
  it.each([
    [{ seconds: 0.9, fullSeconds: 2 }, "bar 5 (heard in part: 0.9 of 2 s)"],
    [{ seconds: 1.95, fullSeconds: 2 }, "bar 5 (1.95 s)"],
    [{ seconds: 0.9 }, "bar 5 (0.9 s)"],
  ])("says when its bars were heard only in part: %o", (times, label) => {
    setupListenerTracks([{ path: T0, id: "t0", listener: listenerOf(times) }]);

    expect(audioOf({ analysisRange: "5" })).toMatch(`${label}: pk`);
  });

  // Song bars keep counting while Session clips loop: point at the latest run.
  it.each([
    ["1-2", "1-2"],
    ["1-2, 9-12", "9-12"],
  ])("says bars 5-6 weren't measured, measured %s: read %s", (all, latest) => {
    setupListenerTracks([
      {
        path: T0,
        id: "t0",
        listener: (request) => ({
          success: true,
          listener: true,
          range: [request.from, request.to],
          measuredBars: "",
          allBars: all,
        }),
      },
    ]);

    expect(audioOf({ analysisRange: "5-6" })).toBe(
      `bars 5-6: nothing measured (measured: ${all}). ${songBars(latest)}\n${FADER_AFTER}\n${CLEAN_UP}`,
    );
  });

  it("points at the latest bars the listener names, not the highest numbers", () => {
    setupListenerTracks([
      {
        path: T0,
        id: "t0",
        listener: (request) => ({
          success: true,
          listener: true,
          range: [request.from, request.to],
          measuredBars: "",
          allBars: "1-2, 9-12",
          latestBars: "1-2",
        }),
      },
    ]);

    expect(audioOf({ analysisRange: "5-6" })).toBe(
      `bars 5-6: nothing measured (measured: 1-2, 9-12). ${songBars("1-2")}\n${FADER_AFTER}\n${CLEAN_UP}`,
    );
  });

  it("calls a band with no side signal mono", () => {
    setupListenerTracks([
      {
        path: T0,
        id: "t0",
        listener: listenerOf({ width: { lo: null, mid: -10, hi: null } }),
      },
    ]);

    expect(audioOf()).toContain("| S/M lo mono mid -10 hi mono |");
  });

  // Live's Complex warp mode leaves a mono file's sides a hair apart.
  it("calls a band with its side over 100 dB under the mid mono", () => {
    setupListenerTracks([
      {
        path: T0,
        id: "t0",
        listener: listenerOf({ width: { lo: -158.4, mid: -100, hi: -100.1 } }),
      },
    ]);

    expect(audioOf()).toContain("| S/M lo mono mid -100 hi mono |");
  });

  it("shows no width change between two sides far under the mid", () => {
    setupListenerTracks([
      {
        path: T0,
        id: "t0",
        listener: (request) =>
          reading([Number(request.from), Number(request.to)], {
            width:
              request.from === 5
                ? { lo: -120, mid: -141.5, hi: null }
                : { lo: -158.4, mid: null, hi: -132 },
          }),
      },
    ]);

    expect(audioOf({ analysisRange: "1-4", analysisCompare: "5-8" })).toContain(
      "second value): no change above thresholds",
    );
  });

  it.each<[string, SideMid, SideMid, string]>([
    ["mono to wide", null, -10, "S/M lo mono→-10"],
    ["wide to mono", -10, null, "S/M lo -10→mono"],
    ["mono to a side just loud enough", -100.1, -100, "S/M lo mono→-100"],
    ["wide to all-side", -10, 187.3, "S/M lo -10→all-side"],
    ["all-side to wide", 187.3, -10, "S/M lo all-side→-10"],
    ["mono to all-side", null, 187.3, "S/M lo mono→all-side"],
    ["all-side to mono", 187.3, null, "S/M lo all-side→mono"],
    ["all-side both times", 187.3, 150, "no change above thresholds"],
    ["mono both times", null, null, "no change above thresholds"],
    ["a change under 1.5 dB", -10, -8.6, "no change above thresholds"],
    ["mono to silent", null, "silent", "no change above thresholds"],
    ["silent to wide", "silent", -10, "no change above thresholds"],
  ])("says how the width changed: %s", (_label, before, after, change) => {
    setupListenerTracks([
      {
        path: T0,
        id: "t0",
        listener: (request) =>
          reading([Number(request.from), Number(request.to)], {
            width: {
              lo: request.from === 5 ? after : before,
              mid: -10,
              hi: -8,
            },
          }),
      },
    ]);

    expect(
      String(audioOf({ analysisRange: "1-4", analysisCompare: "5-8" })).split(
        "\n",
      )[2],
    ).toBe(
      `bars 1-4 → bars 5-8 (each change shown as first value → second value): ${change}`,
    );
  });

  it("calls a band with nothing in it silent, not mono", () => {
    setupListenerTracks([
      {
        path: T0,
        id: "t0",
        listener: listenerOf({ width: { lo: null, mid: -10, hi: "silent" } }),
      },
    ]);

    expect(audioOf()).toContain("| S/M lo mono mid -10 hi silent |");
  });

  // L and R cancel: all side, no mid, so side/mid reads off the scale.
  it("calls a band with no mid signal all-side", () => {
    setupListenerTracks([
      {
        path: T0,
        id: "t0",
        listener: listenerOf({ width: { lo: 185, mid: 100, hi: -8 } }),
      },
    ]);

    expect(audioOf()).toContain("| S/M lo all-side mid 100 hi -8 |");
  });

  it.each([
    ["silent", { lufs: -80 }, "silent"],
    ["clipping on clipped samples", { clipped: 3 }, "clipping"],
    ["clipping at full scale", { peak: 0 }, "clipping"],
    ["out-of-phase low end", { lowCorr: -0.2 }, "low_end_out_of_phase"],
    ["wide low end", { lowCorr: 0.3 }, "low_end_wide"],
    ["low crest", { crest: 5 }, "low_crest"],
  ])("flags %s", (_label, overrides, flag) => {
    setupListenerTracks([
      { path: T0, id: "t0", listener: listenerOf(overrides) },
    ]);

    expect(audioOf()).toMatch(new RegExp(`flags ${flag}\n`));
  });

  it("adds a second range and what changed from the first", () => {
    setupListenerTracks([
      {
        path: T0,
        id: "t0",
        listener: (request) =>
          reading(
            [Number(request.from), Number(request.to)],
            request.from === 5
              ? {
                  lufs: -12.5,
                  crest: 12,
                  // A silent band has no width to compare.
                  width: { lo: -20, mid: -6, hi: "silent" },
                  absBands: { ...BANDS, lmid: -22.4 },
                  tilt: -2,
                }
              : {},
          ),
      },
    ]);

    expect(
      String(audioOf({ analysisRange: "1-4", analysisCompare: "5-8" })).split(
        "\n",
      ),
    ).toStrictEqual([
      LINE,
      expect.stringMatching(/^bars 5-8 \(7\.3 s\): pk -3 lufs -12\.5 cr 12 /),
      "bars 1-4 → bars 5-8 (each change shown as first value → second value): lufs -16→-12.5, crest 15→12, S/M mid -10→-6, lmid dBFS -26→-22, tilt -3→-2",
      FADER_AFTER,
      CLEAN_UP,
    ]);
  });

  // A band 25+ dB under the loudest reads high from its neighbours.
  it("shows quiet bands as ceilings, in a reading and in what changed", () => {
    const quiet = { absBands: { ...BANDS, air: -55 } };

    setupListenerTracks([
      {
        path: T0,
        id: "t0",
        listener: (request) =>
          reading(
            [Number(request.from), Number(request.to)],
            request.from === 5 ? { absBands: { ...BANDS, air: -40 } } : quiet,
          ),
      },
    ]);

    const lines = String(
      audioOf({ analysisRange: "1-4", analysisCompare: "5-8" }),
    ).split("\n");

    expect(lines[0]).toContain(
      "dBFS sub -30 bass -24 lmid -26 mid -27 pres -30 bril -33 air ≤-55 |",
    );
    expect(lines[1]).toContain(" air -40 |");
    expect(lines[2]).toMatch(/: air dBFS ≤-55→-40$/);
  });

  it("names single bars in the change line, and says when nothing changed", () => {
    setupListenerTracks([
      {
        path: T0,
        id: "t0",
        listener: (request) =>
          reading([Number(request.from), Number(request.to)]),
      },
    ]);

    expect(
      String(audioOf({ analysisRange: "1", analysisCompare: "2" })).split(
        "\n",
      )[2],
    ).toBe(
      "bar 1 → bar 2 (each change shown as first value → second value): no change above thresholds",
    );
  });

  it("says when a second range changed nothing worth naming", () => {
    setupListenerTracks([{ path: T0, id: "t0", listener: listenerOf() }]);

    expect(String(audioOf({ analysisCompare: "1-4" })).split("\n")[2]).toBe(
      "bars 1-4 → bars 1-4 (each change shown as first value → second value): no change above thresholds",
    );
  });

  it("leaves the change line out when the second range has nothing", () => {
    setupListenerTracks([
      {
        path: T0,
        id: "t0",
        listener: (request) =>
          request.from === 9
            ? { success: true, listener: true, range: [9, 9], allBars: "1" }
            : listenerOf()(request),
      },
    ]);

    expect(String(audioOf({ analysisCompare: "9" })).split("\n")).toStrictEqual(
      [
        LINE,
        `bar 9: nothing measured (measured: 1). ${songBars("1")}`,
        FADER_AFTER,
        CLEAN_UP,
      ],
    );
  });

  const NOT_A_RANGE =
    'is not a bar range or clip slot. Use "5", "1-8" (bars start at 1) or "s2" (a Session clip slot).';

  it.each([
    ["analysisRange", "soon", NOT_A_RANGE],
    ["analysisCompare", "8-3", NOT_A_RANGE],
    [
      "analysisReferenceRange",
      "s2",
      'is not a bar range. Use "5" or "1-8" (bars start at 1).',
    ],
  ])("refuses %s %s, which it can't read", (name, text, why) => {
    const heard = setupListenerTracks([
      { path: T0, id: "t0", listener: listenerOf() },
    ]);

    expect(audioOf({ [name]: text })).toBe(`${name} "${text}" ${why}`);
    expect(heard).toStrictEqual([]);
  });

  it("says nothing was measured when the listener stops answering", () => {
    setupListenerTracks([
      {
        path: T0,
        id: "t0",
        listener: (request) =>
          request.from === 9 ? null : listenerOf()(request),
      },
    ]);

    expect(String(audioOf({ analysisCompare: "9" })).split("\n")).toStrictEqual(
      [
        LINE,
        "bar 9: nothing measured. Play them (ppal-playback play-arrangement with endTime; Session clip/scene: endAfter), then read again.",
        FADER_AFTER,
        CLEAN_UP,
      ],
    );
  });

  it("compares with nothing when its own bars have nothing measured", () => {
    const heard = setupListenerTracks([
      {
        path: T0,
        id: "t0",
        listener: (request) => ({
          success: true,
          listener: true,
          range: [request.from, request.to],
          measuredBars: "",
          allBars: "1",
        }),
      },
    ]);

    expect(audioOf({ analysisRange: "5", analysisCompare: "1" })).toBe(
      `bar 5: nothing measured (measured: 1). ${songBars("1")}\n${FADER_AFTER}\n${CLEAN_UP}`,
    );
    expect(heard).toHaveLength(1);
  });

  it("reads nothing unless the call asks for audio", () => {
    const heard = setupListenerTracks([
      { path: T0, id: "t0", listener: listenerOf() },
    ]);

    expect(readOneTrack({ trackIndex: 0 })).not.toHaveProperty("audioAnalysis");
    expect(heard).toStrictEqual([]);
  });
});
