// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import { registerMockObject } from "#src/test/mocks/mock-registry.ts";
import { readOneTrack } from "../../../read-track.ts";
import { type ListenerBand } from "../../../helpers/audio/listener-reading.ts";
import {
  BANDS,
  listenerOf,
  setupListenerTracks,
  MAIN,
} from "./listener-fixtures.ts";

const REF = String(livePath.track(3));

// The mix is the main track; the reference is t3, muted unless a test says.
function compare(args: Record<string, unknown> = {}): string[] {
  const audio = readOneTrack({
    path: "mt",
    include: ["audio-analysis"],
    analysisReference: "t3",
    ...args,
  }).audioAnalysis;

  // Between the reading and the two closing lines.
  return String(audio).split("\n").slice(1, -2);
}

function louderBy(
  db: number,
  band?: ListenerBand,
): Record<ListenerBand, number> {
  return Object.fromEntries(
    Object.entries(BANDS).map(([name, value]) => [
      name,
      value + db + (name === band ? 3 : 0),
    ]),
  ) as Record<ListenerBand, number>;
}

// The mix is 3 dB up in lmid against the reference, level-matched.
function setupLmidMix(parts: Parameters<typeof setupListenerTracks>[0]): void {
  setupListenerTracks([
    {
      path: MAIN,
      id: "main",
      listener: listenerOf({ absBands: louderBy(0, "lmid") }),
    },
    ...parts,
    {
      path: REF,
      id: "ref",
      mute: true,
      listener: listenerOf({ absBands: louderBy(-6) }),
    },
  ]);
}

describe("readOneTrack include audio-analysis with analysisReference", () => {
  it("says no band differs when the mix matches the reference, level aside", () => {
    setupListenerTracks([
      { path: MAIN, id: "main", listener: listenerOf() },
      {
        path: REF,
        id: "ref",
        mute: true,
        listener: listenerOf({ lufs: -10, absBands: louderBy(6) }),
      },
    ]);

    expect(compare()).toStrictEqual([
      "vs reference t3 bars 1-4 (7.3 s): lufs -16 vs -10, peak -3 vs -3, crest 15 vs 15.",
      "Bands vs reference (level-matched): no band differs by 1.5 dB or more.",
    ]);
  });

  it("names the band that differs and the tracks behind it, after their faders", () => {
    setupLmidMix([
      {
        path: String(livePath.track(0)),
        id: "keys",
        name: "Keys",
        listener: listenerOf(),
      },
      {
        path: String(livePath.track(1)),
        id: "drums",
        name: "Drums",
        volume: 4.8,
        listener: listenerOf(),
      },
      {
        path: String(livePath.track(2)),
        id: "muted",
        mute: true,
        listener: listenerOf({ absBands: louderBy(20) }),
      },
      {
        path: String(livePath.returnTrack(0)),
        id: "verb",
        name: "Verb",
        volume: "-inf",
        listener: listenerOf(),
      },
    ]);

    expect(compare()[1]).toBe(
      "250-500 Hz: +3 dB vs reference (level-matched). Biggest contributors in the mix: Drums 75%, Keys 25%, Verb 0%.",
    );
  });

  // Left and right cancel, at the default level in both.
  const flipped = {
    bandsL: BANDS,
    bandsR: BANDS,
    bandCorr: Object.fromEntries(
      Object.keys(BANDS).map((band) => [band, -1]),
    ) as Record<ListenerBand, number>,
  };
  const mono = {
    ...flipped,
    bandCorr: Object.fromEntries(
      Object.keys(BANDS).map((band) => [band, 1]),
    ) as Record<ListenerBand, number>,
  };

  it.each([
    ["by both sides, so one that cancels counts", mono, "Bass 50%, Keys 50%"],
    // Its listener predates per-side bands, so only mid can be compared.
    ["by mid when a listener is older", {}, "Keys 100%, Bass 0%"],
  ])("weighs the tracks behind a band %s", (_label, keys, expected) => {
    setupLmidMix([
      {
        path: String(livePath.track(0)),
        id: "bass",
        name: "Bass",
        listener: listenerOf(flipped),
      },
      {
        path: String(livePath.track(1)),
        id: "keys",
        name: "Keys",
        listener: listenerOf(keys),
      },
    ]);

    expect(compare()[1]).toContain(
      `Biggest contributors in the mix: ${expected}.`,
    );
  });

  it.each([0, 0.5])(
    "gives each track 0 percent when split pans, both at %d, cancel them all",
    (pan) => {
      setupLmidMix(
        ["Bass", "Keys"].map((name, i) => ({
          path: String(livePath.track(i)),
          id: name,
          name,
          split: [pan, pan],
          listener: listenerOf(flipped),
        })),
      );

      expect(compare()[1]).toContain(
        "Biggest contributors in the mix: Bass 0%, Keys 0%.",
      );
    },
  );

  // Cancelled by the group's pan rather than the track's, rounding leaves a
  // power just under 0.
  it("gives 0% when a group's split pan cancels its only track", () => {
    setupLmidMix([
      { path: String(livePath.track(0)), id: "bus", split: [0, 0] },
      {
        path: String(livePath.track(1)),
        id: "bass",
        name: "Bass",
        groupId: "bus",
        split: [-0.3, 0.3],
        listener: listenerOf(flipped),
      },
    ]);

    expect(compare()[1]).toContain("Biggest contributors in the mix: Bass 0%.");
  });

  it("counts a measured group once, not again for its tracks", () => {
    setupLmidMix([
      {
        path: String(livePath.track(0)),
        id: "bus",
        name: "Bus",
        listener: listenerOf(),
      },
      {
        path: String(livePath.track(4)),
        id: "hat",
        name: "Hat",
        groupId: "bus",
      },
      // Inside the measured bus, at the bus's level: leaving it in would double it.
      {
        path: String(livePath.track(1)),
        id: "kick",
        name: "Kick",
        groupId: "bus",
        listener: listenerOf(),
      },
      {
        path: String(livePath.track(2)),
        id: "keys",
        name: "Keys",
        listener: listenerOf(),
      },
    ]);

    expect(compare().slice(1)).toStrictEqual([
      "250-500 Hz: +3 dB vs reference (level-matched). Biggest contributors in the mix: Bus 50%, Keys 50%.",
    ]);
  });

  it("counts a track whose group isn't among the tracks, on its own fader", () => {
    setupLmidMix([
      {
        path: String(livePath.track(0)),
        id: "kick",
        name: "Kick",
        groupId: "gone",
        volume: 3,
        listener: listenerOf(),
      },
      {
        path: String(livePath.track(1)),
        id: "keys",
        name: "Keys",
        listener: listenerOf(),
      },
    ]);

    // Kick is 3 dB up on its own fader: twice Keys' power.
    expect(compare()[1]).toMatch(
      /contributors in the mix: Kick 67%, Keys 33%\.$/,
    );
  });

  it("adds the faders of the groups a track is in, and skips a muted group's tracks", () => {
    setupLmidMix([
      { path: String(livePath.track(0)), id: "outer", volume: 3 },
      {
        path: String(livePath.track(1)),
        id: "inner",
        groupId: "outer",
        volume: 1.8,
      },
      {
        path: String(livePath.track(2)),
        id: "kick",
        name: "Kick",
        groupId: "inner",
        listener: listenerOf(),
      },
      {
        path: String(livePath.track(4)),
        id: "keys",
        name: "Keys",
        listener: listenerOf(),
      },
      { path: String(livePath.track(5)), id: "off", mute: true },
      {
        path: String(livePath.track(6)),
        id: "pad",
        name: "Pad",
        groupId: "off",
        listener: listenerOf({ absBands: louderBy(20) }),
      },
    ]);

    // Kick is 4.8 dB up through its two groups: three times Keys' power.
    expect(compare()[1]).toMatch(
      /contributors in the mix: Kick 75%, Keys 25%\.$/,
    );
  });

  // A band 25+ dB under a reading's loudest is a ceiling: that level or quieter.
  it.each([
    [
      "a gap away from a ceiling, as a minimum",
      { air: -60 },
      { air: -36 },
      ["6-20 kHz: -24 dB (or more) vs reference (level-matched). No track"],
    ],
    [
      "a gap away from the reference's ceiling",
      { air: -36 },
      { air: -60 },
      ["6-20 kHz: +24 dB (or more) vs reference (level-matched). No track"],
    ],
    [
      "nothing for a band that is a ceiling on both sides",
      { air: -60 },
      { air: -52 },
      ["Bands vs reference (level-matched): no band differs"],
    ],
    // The mix's bass peak makes its air a ceiling, louder than the reference's.
    [
      "nothing for a gap toward a ceiling",
      { bass: 0, air: -36 },
      { air: -45 },
      ["60-250 Hz: +24 dB vs reference (level-matched). No track"],
    ],
  ])("reports %s", (_, mix, ref, starts) => {
    setupListenerTracks([
      {
        path: MAIN,
        id: "main",
        listener: listenerOf({ absBands: { ...BANDS, ...mix } }),
      },
      {
        path: REF,
        id: "ref",
        mute: true,
        listener: listenerOf({ absBands: { ...BANDS, ...ref } }),
      },
    ]);

    const lines = compare().slice(1);

    expect(
      lines.map((line, i) => line.slice(0, starts[i]?.length)),
    ).toStrictEqual(starts);
  });

  it("signs a band that is quieter than the reference", () => {
    setupListenerTracks([
      { path: MAIN, id: "main", listener: listenerOf() },
      {
        path: REF,
        id: "ref",
        mute: true,
        listener: listenerOf({ absBands: louderBy(0, "pres") }),
      },
    ]);

    expect(compare()[1]).toMatch(/^2-4 kHz: -3 dB vs reference/);
  });

  it("names missing contributors once across differing bands", () => {
    setupListenerTracks([
      {
        path: MAIN,
        id: "main",
        listener: listenerOf({
          absBands: { ...louderBy(0, "mid"), pres: BANDS.pres + 3 },
        }),
      },
      { path: String(livePath.track(0)), id: "bare", name: "Bare" },
      {
        path: String(livePath.track(1)),
        id: "late",
        name: "Late",
        listener: (request) => ({
          success: true,
          listener: true,
          range: [request.from, request.to],
          measuredBars: "",
          allBars: "9",
        }),
      },
      {
        path: String(livePath.track(2)),
        id: "pad",
        name: "Pad",
        listener: listenerOf(),
      },
      { path: REF, id: "ref", mute: true, listener: listenerOf() },
    ]);

    expect(compare().slice(1)).toStrictEqual([
      "500 Hz-2 kHz: +3 dB vs reference (level-matched). Biggest contributors in the mix: Pad 100%.",
      "2-4 kHz: +3 dB vs reference (level-matched). Biggest contributors in the mix: Pad 100%.",
      "Not counted (nothing measured): Bare, Late.",
    ]);
  });

  it("separates frozen and unheard tracks when none were measured", () => {
    setupLmidMix([
      { path: String(livePath.track(0)), id: "bare", name: "Bare" },
      { path: String(livePath.track(1)), id: "ice", name: "Ice", frozen: true },
      { path: String(livePath.track(2)), id: "off", name: "Off", mute: true },
    ]);

    expect(compare().slice(1)).toStrictEqual([
      "250-500 Hz: +3 dB vs reference (level-matched). No track the mix hears was measured to say which tracks.",
      "Not counted (nothing measured): Bare.",
      "Not counted (frozen, so a listener can't hear it): Ice.",
    ]);
  });

  it("names at most three contributors", () => {
    const tracks = [0, 1, 2, 4].map((index) => ({
      path: String(livePath.track(index)),
      id: `t${index}`,
      name: `T${index}`,
      listener: listenerOf(),
    }));

    setupListenerTracks([
      {
        path: MAIN,
        id: "main",
        listener: listenerOf({ absBands: louderBy(0, "air") }),
      },
      { path: REF, id: "ref", mute: true, listener: listenerOf() },
      ...tracks,
    ]);

    expect(compare()[1]).toBe(
      "6-20 kHz: +3 dB vs reference (level-matched). Biggest contributors in the mix: T0 25%, T1 25%, T2 25%.",
    );
  });

  // Bus is the mix and holds Bass; Keys is outside it.
  function compareBus(bassGroup: string, keysGroup?: string): string[] {
    setupListenerTracks([
      {
        path: String(livePath.track(0)),
        id: "bus",
        name: "Bus",
        groupId: "outer",
        listener: listenerOf({ absBands: louderBy(0, "bass") }),
      },
      {
        path: String(livePath.track(1)),
        id: "bass",
        name: "Bass",
        groupId: bassGroup,
        listener: listenerOf(),
      },
      {
        path: String(livePath.track(2)),
        id: "keys",
        name: "Keys",
        ...(keysGroup != null && { groupId: keysGroup }),
        listener: listenerOf(),
      },
      // A muted group above the mix doesn't silence what the mix hears.
      { path: String(livePath.track(4)), id: "outer", mute: true },
      { path: REF, id: "ref", mute: true, listener: listenerOf() },
    ]);

    const audio = readOneTrack({
      path: "t0",
      include: ["audio-analysis"],
      analysisReference: "t3",
    }).audioAnalysis;

    // After the not-in-the-mix line, the reading and the reference line.
    return String(audio).split("\n").slice(3, -2);
  }

  it("names only the tracks inside a group mix, not the group itself", () => {
    expect(compareBus("bus")).toStrictEqual([
      "60-250 Hz: +3 dB vs reference (level-matched). Biggest contributors in the mix: Bass 100%.",
    ]);
  });

  it("names no tracks for a plain track, and says what would", () => {
    expect(compareBus("0", "0")).toStrictEqual([
      "60-250 Hz: +3 dB vs reference (level-matched).",
      "To see which tracks are behind a band, compare mt or a group.",
    ]);
  });

  it.each([
    ["no other track has a listener", []],
    [
      "every listened track is silenced",
      [
        { path: String(livePath.track(0)), id: "vox", name: "Vox" },
        {
          path: String(livePath.track(1)),
          id: "bass",
          soloedOut: true,
          listener: listenerOf(),
        },
      ],
    ],
  ])("says so when %s", (_, parts) => {
    setupListenerTracks([
      {
        path: MAIN,
        id: "main",
        listener: listenerOf({ absBands: louderBy(0, "sub") }),
      },
      ...parts,
      { path: REF, id: "ref", mute: true, listener: listenerOf() },
    ]);

    expect(compare()[1]).toBe(
      "20-60 Hz: +3 dB vs reference (level-matched). No track the mix hears was measured to say which tracks.",
    );
  });

  it("reads the reference's own bars when analysisReferenceRange names them", () => {
    const heard = setupListenerTracks([
      { path: MAIN, id: "main", listener: listenerOf() },
      { path: REF, id: "ref", mute: true, listener: listenerOf() },
    ]);

    expect(
      compare({ analysisRange: "1-4", analysisReferenceRange: "9-12" })[0],
    ).toMatch(/^vs reference t3 bars 9-12 \(7\.3 s\): /);
    expect(heard.at(-1)).toStrictEqual(
      expect.objectContaining({ deviceId: "ref-listener", from: 9, to: 12 }),
    );
  });

  it("adds the reference after a second range when the call names both", () => {
    setupListenerTracks([
      { path: MAIN, id: "main", listener: listenerOf() },
      { path: REF, id: "ref", mute: true, listener: listenerOf() },
    ]);

    const lines = compare({ analysisRange: "1-2", analysisCompare: "3-4" });

    expect(lines.map((line) => line.split(" ")[0])).toStrictEqual([
      "bars",
      "bars",
      "vs",
      "Bands",
    ]);
  });

  it("says when the reference has no listener", () => {
    setupListenerTracks([
      { path: MAIN, id: "main", listener: listenerOf() },
      { path: REF, id: "ref", mute: true },
    ]);

    expect(compare()).toStrictEqual([
      "No listener on reference t3: ask the user before adding one there. Then play the reference (ppal-playback play-arrangement with endTime; Session clip/scene: endAfter).",
    ]);
  });

  it("skips the comparison when the mix itself is silent", () => {
    setupListenerTracks([
      { path: MAIN, id: "main", listener: listenerOf({ lufs: -70.1 }) },
      {
        path: REF,
        id: "ref",
        mute: true,
        listener: listenerOf({ absBands: louderBy(0, "pres") }),
      },
    ]);

    expect(compare()).toStrictEqual([
      "Nothing to compare with reference t3: this track is silent in these bars. Set analysisRange to bars where it has audio.",
    ]);
  });

  /**
   * Compare against a reference of the given loudness.
   * @param lufs - The reference's loudness
   * @returns The comparison's lines
   */
  function compareWithReferenceAt(lufs: number): ReturnType<typeof compare> {
    setupListenerTracks([
      { path: MAIN, id: "main", listener: listenerOf() },
      {
        path: String(livePath.track(0)),
        id: "pad",
        name: "Pad",
        listener: listenerOf(),
      },
      {
        path: REF,
        id: "ref",
        mute: true,
        listener: listenerOf({ lufs, absBands: louderBy(0, "pres") }),
      },
    ]);

    return compare({ analysisReferenceRange: "9-12" });
  }

  it("compares with a reference at -70 LUFS", () => {
    expect(compareWithReferenceAt(-70)[1]).toContain(
      "2-4 kHz: -3 dB vs reference",
    );
  });

  it("calls a reference below -70 LUFS silent", () => {
    expect(compareWithReferenceAt(-70.1)).toStrictEqual([
      "Reference t3 bars 9-12 (7.3 s) is silent. Set analysisReferenceRange to bars where it has audio.",
    ]);
  });

  it("says when the reference measured nothing in its bars", () => {
    setupListenerTracks([
      { path: MAIN, id: "main", listener: listenerOf() },
      {
        path: REF,
        id: "ref",
        mute: true,
        listener: () => ({
          success: true,
          listener: true,
          range: [1, 4],
          allBars: "",
        }),
      },
    ]);

    expect(compare()).toStrictEqual([
      "Reference bars 1-4: nothing measured. Play them (ppal-playback play-arrangement with endTime; Session clip/scene: endAfter), then read again.",
    ]);
  });

  it("explains a reference path that names no track", () => {
    setupListenerTracks([{ path: MAIN, id: "main", listener: listenerOf() }]);
    registerMockObject("0", { path: livePath.track(9) });

    expect(compare({ analysisReference: "t9" })[0]).toMatch(
      /analysisReference/,
    );
  });

  describe("a reference the mix hears", () => {
    const UNMUTED =
      "Reference t3 isn't muted, so this track hears it too: mute it.";
    const REPLAY =
      "Then play the reference (ppal-playback play-arrangement with endTime; Session clip/scene: endAfter).";

    it("asks to mute it when the main track hears it", () => {
      setupListenerTracks([
        { path: MAIN, id: "main", listener: listenerOf() },
        { path: REF, id: "ref", listener: listenerOf() },
      ]);

      expect(compare()).toStrictEqual([`${UNMUTED} ${REPLAY}`]);
    });

    it("names a missing listener too", () => {
      setupListenerTracks([
        { path: MAIN, id: "main", listener: listenerOf() },
        { path: REF, id: "ref" },
      ]);

      expect(compare()).toStrictEqual([
        `${UNMUTED} No listener on reference t3: ask the user before adding one there. ${REPLAY}`,
      ]);
    });

    it("asks to mute it when the mix is a group it sits in", () => {
      setupListenerTracks([
        { path: String(livePath.track(0)), id: "bus", listener: listenerOf() },
        { path: REF, id: "ref", groupId: "bus", listener: listenerOf() },
      ]);

      const audio = readOneTrack({
        path: "t0",
        include: ["audio-analysis"],
        analysisReference: "t3",
      }).audioAnalysis;

      expect(String(audio)).toContain(`${UNMUTED} ${REPLAY}`);
    });

    it.each([
      ["a muted group holds it", "mt", true],
      ["the mix is another track", "t1", false],
    ])("compares as usual when %s", (_, path, groupMuted) => {
      setupListenerTracks([
        { path: MAIN, id: "main", listener: listenerOf() },
        {
          path: String(livePath.track(0)),
          id: "bus",
          mute: groupMuted,
          listener: listenerOf(),
        },
        { path: String(livePath.track(1)), id: "bass", listener: listenerOf() },
        { path: REF, id: "ref", groupId: "bus", listener: listenerOf() },
      ]);

      const audio = readOneTrack({
        path,
        include: ["audio-analysis"],
        analysisReference: "t3",
      }).audioAnalysis;

      expect(String(audio)).toContain("vs reference t3 bars 1-4");
    });

    it.each([
      ["it", { soloedOut: true }, {}],
      ["its group", {}, { soloedOut: true }],
    ])(
      "compares as usual when another track's solo silences %s",
      (_, ref, bus) => {
        setupListenerTracks([
          { path: MAIN, id: "main", listener: listenerOf() },
          { path: String(livePath.track(0)), id: "bus", ...bus },
          {
            path: REF,
            id: "ref",
            groupId: "bus",
            listener: listenerOf(),
            ...ref,
          },
        ]);

        expect(compare()[0]).toMatch(/^vs reference t3 bars 1-4/);
      },
    );
  });
});
