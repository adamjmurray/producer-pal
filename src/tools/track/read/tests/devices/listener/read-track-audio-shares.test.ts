// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import { readOneTrack } from "../../../read-track.ts";
import {
  LISTENER_BANDS,
  type ListenerBand,
  type ListenerReply,
} from "../../../helpers/audio/listener-reading.ts";
import { BANDS, listenerOf, setupListenerTracks } from "./listener-fixtures.ts";

const MAIN = String(livePath.masterTrack());
const T0 = String(livePath.track(0));
const T1 = String(livePath.track(1));
const T2 = String(livePath.track(2));

// Every band at the default level plus the given dB.
const shifted = (db: number): Record<ListenerBand, number> =>
  Object.fromEntries(
    Object.entries(BANDS).map(([band, level]) => [band, level + db]),
  ) as Record<ListenerBand, number>;

const everyBand = (value: number): Record<ListenerBand, number> =>
  Object.fromEntries(LISTENER_BANDS.map((b) => [b, value])) as Record<
    ListenerBand,
    number
  >;

// A reading with left and right per band: left this much over right.
function sided(leftOverRight: number, corr = 0): Partial<ListenerReply> {
  return {
    bandsL: shifted(leftOverRight),
    bandsR: shifted(0),
    bandCorr: everyBand(corr),
  };
}

// The same line for every band.
const eachBand = (text: string): string =>
  LISTENER_BANDS.map((band) => `${band} ${text}`).join(" | ");

function audioOf(path: string, args: Record<string, unknown> = {}): string {
  return String(readOneTrack({ path, include: ["audio"], ...args }).audio);
}

describe("readOneTrack include audio, left vs right and band shares", () => {
  it("shows left minus right per band on the main track", () => {
    setupListenerTracks([
      { path: MAIN, id: "main", listener: listenerOf(sided(3)) },
    ]);

    expect(audioOf("mt")).toContain(
      "| L-R sub +3 bass +3 lmid +3 mid +3 pres +3 bril +3 air +3 |",
    );
  });

  it("leaves left vs right off a plain track, whose listener is before its pan", () => {
    setupListenerTracks([
      { path: T0, id: "t0", listener: listenerOf(sided(3)) },
    ]);

    expect(audioOf("t0")).not.toContain("L-R");
  });

  it("calls a side 40 dB under the other one-sided, and leaves out ceiling bands", () => {
    setupListenerTracks([
      {
        path: MAIN,
        id: "main",
        listener: listenerOf({
          ...sided(60),
          absBands: { ...BANDS, air: -60 },
        }),
      },
    ]);

    expect(audioOf("mt")).toContain(
      "| L-R sub L only bass L only lmid L only mid L only pres L only bril L only |",
    );
  });

  it("names the tracks behind each band after their faders and pans, and the louder side's", () => {
    setupListenerTracks([
      { path: MAIN, id: "main", listener: listenerOf(sided(4)) },
      // Full left: left at +3 dB, right silent.
      {
        path: T0,
        id: "violin",
        name: "Violin",
        pan: -1,
        listener: listenerOf(sided(0)),
      },
      // A quarter of the violin's power, mostly on the right.
      {
        path: T1,
        id: "keys",
        name: "Keys",
        pan: 0.5,
        volume: -6.02,
        listener: listenerOf(sided(0)),
      },
    ]);

    expect(audioOf("mt").split("\n")[1]).toBe(
      `Tracks behind each band (after fader and pan): ${eachBand("Violin 80%, Keys 20%; L Violin 96%")}.`,
    );
  });

  it("pans a split-stereo track's channels one by one", () => {
    setupListenerTracks([
      { path: MAIN, id: "main", listener: listenerOf(sided(0)) },
      // Both channels full left at unity, in phase: they add to 4x the power.
      {
        path: T0,
        id: "a",
        name: "A",
        split: [-1, -1],
        listener: listenerOf(sided(0, 1)),
      },
      {
        path: T1,
        id: "b",
        name: "B",
        volume: -6.02,
        listener: listenerOf(sided(0)),
      },
    ]);

    expect(audioOf("mt").split("\n")[1]).toBe(
      `Tracks behind each band (after fader and pan): ${eachBand("A 89%, B 11%")}.`,
    );
  });

  it("gives 0% when split pans at the same spot cancel every track", () => {
    setupListenerTracks([
      { path: MAIN, id: "main", listener: listenerOf(sided(0)) },
      {
        path: T0,
        id: "bass",
        name: "Bass",
        split: [0, 0],
        listener: listenerOf(sided(0, -1)),
      },
    ]);

    expect(audioOf("mt").split("\n")[1]).toBe(
      `Tracks behind each band (after fader and pan): ${eachBand("Bass 0%")}.`,
    );
  });

  it("names the right side's track when the mix leans right", () => {
    setupListenerTracks([
      {
        path: MAIN,
        id: "main",
        listener: listenerOf({ ...sided(0), bandsL: shifted(-60) }),
      },
      {
        path: T0,
        id: "a",
        name: "A",
        pan: -1,
        listener: listenerOf(sided(0)),
      },
      {
        path: T1,
        id: "b",
        name: "B",
        pan: 1,
        volume: -3.01,
        listener: listenerOf(sided(0)),
      },
    ]);

    const lines = audioOf("mt").split("\n");

    expect(lines[0]).toContain("| L-R sub R only ");
    expect(lines[1]).toBe(
      `Tracks behind each band (after fader and pan): ${eachBand("A 67%, B 33%; R B 100%")}.`,
    );
  });

  it("names the louder side's track only when it adds something", () => {
    setupListenerTracks([
      { path: MAIN, id: "main", listener: listenerOf(sided(6)) },
      {
        path: T0,
        id: "a",
        name: "A",
        pan: -0.2,
        listener: listenerOf(sided(0)),
      },
      {
        path: T1,
        id: "b",
        name: "B",
        volume: -20,
        listener: listenerOf(sided(0)),
      },
    ]);

    expect(audioOf("mt").split("\n")[1]).toBe(
      `Tracks behind each band (after fader and pan): ${eachBand("A 99%")}.`,
    );
  });

  it("lists the tracks feeding the mix it couldn't count", () => {
    setupListenerTracks([
      { path: MAIN, id: "main", listener: listenerOf(sided(0)) },
      { path: T0, id: "a", name: "A", listener: listenerOf(sided(0)) },
      { path: T1, id: "pad", name: "Pad" },
      { path: T2, id: "midi", name: "MIDI", noAudio: true },
      {
        path: String(livePath.track(3)),
        id: "muted",
        name: "Muted",
        mute: true,
      },
    ]);

    expect(audioOf("mt").split("\n")[1]).toBe(
      `Tracks behind each band (after fader and pan): ${eachBand("A 100%")}. Not counted (nothing measured): Pad.`,
    );
  });

  it("weighs every track by mid when one listener predates per-side bands", () => {
    setupListenerTracks([
      { path: MAIN, id: "main", listener: listenerOf(sided(6)) },
      { path: T0, id: "old", name: "Old", listener: listenerOf() },
      {
        path: T1,
        id: "new",
        name: "New",
        volume: -4.77,
        listener: listenerOf(sided(0, 1)),
      },
    ]);

    expect(audioOf("mt").split("\n")[1]).toBe(
      `Tracks behind each band (after fader and pan): ${eachBand("Old 75%, New 25%")}.`,
    );
  });

  it("names only what it couldn't count when no track the mix hears has a listener", () => {
    setupListenerTracks([
      { path: MAIN, id: "main", listener: listenerOf(sided(0)) },
      { path: T0, id: "vox", name: "Vox" },
      {
        path: T1,
        id: "bass",
        name: "Bass",
        soloedOut: true,
        listener: listenerOf(sided(0)),
      },
    ]);

    expect(audioOf("mt").split("\n")[1]).toBe(
      "Not counted (nothing measured): Vox.",
    );
  });

  it("gives no shares line when nothing the mix hears is left to name", () => {
    setupListenerTracks([
      { path: MAIN, id: "main", listener: listenerOf(sided(0)) },
      { path: T0, id: "midi", noAudio: true },
    ]);

    expect(audioOf("mt")).not.toMatch(/Tracks behind|Not counted/);
  });

  it("reads a group's balance and the tracks inside it", () => {
    setupListenerTracks([
      {
        path: T0,
        id: "bus",
        name: "Bus",
        group: true,
        listener: listenerOf(sided(2)),
      },
      {
        path: T1,
        id: "in",
        name: "In",
        groupId: "bus",
        listener: listenerOf(sided(0)),
      },
      { path: T2, id: "out", name: "Out", listener: listenerOf(sided(0)) },
    ]);

    const lines = audioOf("t0").split("\n");

    expect(lines[0]).toContain("| L-R sub +2 ");
    expect(lines[1]).toBe(
      `Tracks behind each band (after fader and pan): ${eachBand("In 100%")}.`,
    );
  });

  it("names the bands whose balance moved in a compare", () => {
    setupListenerTracks([
      {
        path: MAIN,
        id: "main",
        listener: (request) =>
          Number(request.from) === 1
            ? { ...listenerOf(sided(6))(request) }
            : {
                ...listenerOf(sided(2))(request),
                // A ceiling on one side has no balance to compare.
                absBands: { ...BANDS, air: -60 },
              },
      },
    ]);

    expect(
      audioOf("mt", { audioRange: "1", audioCompare: "2" }).split("\n")[2],
    ).toMatch(
      /air dBFS -36→≤-60, sub L-R \+6→\+2, bass L-R \+6→\+2, lmid L-R \+6→\+2, mid L-R \+6→\+2, pres L-R \+6→\+2, bril L-R \+6→\+2$/,
    );
  });
});
