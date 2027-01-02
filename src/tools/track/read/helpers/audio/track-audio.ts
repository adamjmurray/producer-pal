// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import {
  askAnalyzer,
  type AudioMetrics,
  type AudioTarget,
  barsMeasured,
  noBarsMessage,
  findAnalyzerReading,
  FROZEN_UNMEASURED,
  measuredVsChange,
  isCeiling,
  ANALYZER_BANDS,
  type AnalyzerBand,
  type AnalyzerReading,
  parseAudioTarget,
  parseBarRange,
  playBars,
  SILENCE_LUFS,
  sentence,
  type SideMid,
} from "./analyzer-reading.ts";
import { isGroupTrack } from "#src/tools/shared/arrangement/tracks/tracks-inside-group.ts";
import { isFrozenTrack } from "#src/tools/shared/arrangement/tracks/frozen-track.ts";
import { ANALYZER_NAME } from "#src/tools/device/placement/analyzer-device-name.ts";
import { analysisParam } from "./analysis-params.ts";
import { notInMix } from "./not-in-mix.ts";
import { type ReadTrackArgs } from "../read-track-targets.ts";
import { compareToReference } from "./track-audio-reference.ts";
import { bandShares } from "./track-audio-shares.ts";
import { levelFields } from "./track-audio-levels.ts";
import { sideChanges, sidesLine } from "./track-audio-sides.ts";

// Models left analyzers on in evals even with the Skill saying to remove them.
const CLEAN_UP =
  "When the user is done, delete the analyzers you added (ppal-delete): they cost CPU while Live plays.";

// It measures what reaches it, so it goes last in the chain.
const ADD_ANALYZER = `No analyzer on this track. Each one costs CPU while Live plays, so ask the user before adding one, last in the chain: ppal-create-device deviceName="${ANALYZER_NAME}" path="<track path>/d+".`;

const NOT_LAST =
  "This analyzer isn't last in the chain, so it misses the devices after it: move it to the end (ppal-update-device toPath), unless you're measuring the input to the device after it.";

// The fader comes after the analyzer, so a model that turns it sees no change.
const FADER_AFTER =
  "To change an analyzer's readings, use a device before it (a Utility for level or pan): the track's fader, pan and mute come after it.";

const REPLAY = "Bars from before your last change don't include it";

const RECORDS = "it records whenever the transport runs.";

const TO_MEASURE = "the bars to measure";

/**
 * The `audioAnalysis` field of a track read: measurements from the PPal
 * Analyzer on the track, when the call asks for them.
 * @param track - The track read
 * @param args - The read's params
 * @param category - "regular", "return" or "master"
 * @param canPlay - Whether the caller can use ppal-playback, to play bars itself
 * @returns `{ audioAnalysis }`, or nothing when the call didn't ask
 */
export function readTrackAudio(
  track: LiveAPI,
  args: ReadTrackArgs,
  category: string,
  canPlay: boolean,
): { audioAnalysis?: string } {
  if (args.include?.includes("audio-analysis") !== true || !track.exists()) {
    return {};
  }

  return { audioAnalysis: audioReport(track, args, category, canPlay) };
}

function audioReport(
  track: LiveAPI,
  args: ReadTrackArgs,
  category: string,
  canPlay: boolean,
): string {
  const bad = badRange(args);

  if (bad != null) {
    return bad;
  }

  if (isFrozenTrack(track)) {
    return sentence(FROZEN_UNMEASURED);
  }

  const devices = track.getChildren("devices");
  const analyzer = findAnalyzerReading(
    devices,
    parseAudioTarget(analysisParam(args, "analysisRange").value),
  );

  if (analyzer == null) {
    return `${ADD_ANALYZER} Then ${playBars(canPlay, TO_MEASURE)}.`;
  }

  const lines = [
    notInMix(track, category),
    measuredReport(track, analyzer, args, canPlay, category),
    devices.at(-1)?.id === analyzer.id ? undefined : NOT_LAST,
    FADER_AFTER,
    CLEAN_UP,
  ];

  return lines.filter((line) => line != null).join("\n");
}

function measuredReport(
  track: LiveAPI,
  analyzer: { id: string; reading: AnalyzerReading },
  args: ReadTrackArgs,
  canPlay: boolean,
  category: string,
): string {
  const mine = analyzer.reading;
  // Others feed it, so its analyzer measures them after their pans: left vs
  // right means something. A plain track's analyzer sits before its own pan.
  const mix = category === "master" || isGroupTrack(track);

  if (mine.allBars === "") {
    const since = mine.moved ? "since it moved here" : "yet";

    return `Analyzer has measured nothing ${since}: ${RECORDS} ${sentence(playBars(canPlay, TO_MEASURE))}, then read again.`;
  }

  if (mine.metrics == null) {
    return noBarsMessage(mine, canPlay, category === "regular");
  }

  const compareRange = parseAudioTarget(
    analysisParam(args, "analysisCompare").value,
  );
  const other =
    compareRange == null
      ? undefined
      : (askAnalyzer(analyzer.id, compareRange) ?? unmeasured(compareRange));
  // Before and after a change, name both sides so the pair reads as one.
  const timing =
    other?.metrics != null && [mine, other].some(measuredBefore)
      ? "all"
      : "before";
  const lines = [describe(mine, mine.metrics, timing, mix)];

  if (other?.metrics != null) {
    lines.push(
      describe(other, other.metrics, timing, mix),
      `${span(mine)} → ${span(other)} (each change shown as first value → second value): ${diff(mine.metrics, other.metrics, mix)}`,
    );
  } else if (other != null) {
    lines.push(noBarsMessage(other, canPlay, category === "regular"));
  } else if (measuredBefore(mine)) {
    lines.push(`${REPLAY}: ${playBars(canPlay, "them again")}, then read.`);
  }

  const reference = analysisParam(args, "analysisReference");

  // A reference compare names the tracks behind each band it flags instead.
  const shares =
    mix && reference.value == null
      ? bandShares(track.id, mine.metrics, mine.range)
      : undefined;

  if (shares != null) {
    lines.push(shares);
  }

  if (reference.value != null) {
    lines.push(
      compareToReference(
        track.id,
        mine.metrics,
        mine.range,
        {
          path: reference.value,
          param: reference.param,
          range: analysisParam(args, "analysisReferenceRange").value,
        },
        canPlay,
      ),
    );
  }

  return lines.join("\n");
}

// Every range param that is set must parse, or nothing is read.
function badRange(args: ReadTrackArgs): string | undefined {
  for (const name of ["analysisRange", "analysisCompare"] as const) {
    const { value: text, param } = analysisParam(args, name);

    if (text != null && parseAudioTarget(text) == null) {
      return `${param} "${text}" is not a bar range or clip slot. Use "5", "1-8" (bars start at 1) or "s2" (a Session clip slot).`;
    }
  }

  const { value: text, param } = analysisParam(args, "analysisReferenceRange");

  if (text != null && parseBarRange(text) == null) {
    return `${param} "${text}" is not a bar range. Use "5" or "1-8" (bars start at 1).`;
  }

  return undefined;
}

function unmeasured(target: AudioTarget): AnalyzerReading {
  return "slot" in target
    ? { range: [1, 1], measuredBars: "", allBars: "", slot: target.slot }
    : { range: target, measuredBars: "", allBars: "" };
}

function span({ range: [from, to], slot }: AnalyzerReading): string {
  if (slot != null) {
    return `clip s${slot}`;
  }

  return from === to ? `bar ${from}` : `bars ${from}-${to}`;
}

function describe(
  reading: AnalyzerReading,
  m: AudioMetrics,
  timing: "before" | "all",
  mix: boolean,
): string {
  const sideMid = Object.entries(m.width)
    .map(([band, db]) => `${band} ${sideMidLabel(db)}`)
    .join(" ");
  const dbfs = ANALYZER_BANDS.map(
    (band) => `${band} ${bandLevel(m, band, m.absBands)}`,
  ).join(" ");
  const flags = flagsOf(m).join(",") || "none";

  return [
    `${barsMeasured(reading, timing)}: pk ${m.peak} lufs ${m.lufs} cr ${m.crest}`,
    ...levelFields(m),
    `corr ${m.corr} low ${m.lowCorr}`,
    `S/M ${sideMid}`,
    `dBFS ${dbfs}`,
    mix ? sidesLine(m) : undefined,
    `tilt ${m.tilt}`,
    `flags ${flags}`,
  ]
    .filter((part) => part != null)
    .join(" | ");
}

// No side reads as mono; no mid (L and R cancel) reads 100+ dB over the floor.
function sideMidLabel(db: SideMid): string | number {
  if (db == null) {
    return "mono";
  }

  if (db === "silent") {
    return db;
  }

  return db > 100 ? "all-side" : db;
}

function flagsOf(m: AudioMetrics): string[] {
  if (m.lufs < SILENCE_LUFS) {
    return ["silent"];
  }

  const flags: string[] = [];

  if (m.clipped > 0 || m.peak >= -0.1) {
    flags.push("clipping");
  }

  if (m.lowCorr < 0) {
    flags.push("low_end_out_of_phase");
  } else if (m.lowCorr < 0.5) {
    flags.push("low_end_wide");
  }

  if (m.crest < 6) {
    flags.push("low_crest");
  }

  return flags;
}

function diff(a: AudioMetrics, b: AudioMetrics, mix: boolean): string {
  const out: string[] = [];

  const add = (
    label: string,
    x: number,
    y: number,
    limit = 1.5,
    [shownX, shownY] = [x, y] as [unknown, unknown],
  ): void => {
    if (Math.abs(y - x) >= limit) {
      out.push(`${label} ${String(shownX)}→${String(shownY)}`);
    }
  };

  add("peak", a.peak, b.peak, 1);
  add("lufs", a.lufs, b.lufs, 1);
  add("crest", a.crest, b.crest);
  add("corr", a.corr, b.corr, 0.1);
  add("low corr", a.lowCorr, b.lowCorr, 0.1);

  for (const band of ["lo", "mid", "hi"] as const) {
    const [x, y] = [a.width[band], b.width[band]];
    const shown = [sideMidLabel(x), sideMidLabel(y)] as [unknown, unknown];

    // The band levels already show sound appearing in a silent band.
    if (x !== "silent" && y !== "silent" && shown[0] !== shown[1]) {
      // Mono is no side at all, so any side is a change past the limit.
      add(`S/M ${band}`, x ?? -Infinity, y ?? -Infinity, 1.5, shown);
    }
  }

  for (const band of ANALYZER_BANDS) {
    for (const [label, key] of [
      ["dBFS", "absBands"],
      ["rel", "bands"],
    ] as const) {
      add(
        `${band} ${label}`,
        Math.round(a[key][band]),
        Math.round(b[key][band]),
        1.5,
        [bandLevel(a, band, a[key]), bandLevel(b, band, b[key])],
      );
    }
  }

  if (mix) {
    out.push(...sideChanges(a, b));
  }

  add("tilt", a.tilt, b.tilt, 0.5);

  return out.join(", ") || "no change above thresholds";
}

function bandLevel(
  m: AudioMetrics,
  band: AnalyzerBand,
  levels: Record<AnalyzerBand, number>,
): string {
  const level = Math.round(levels[band]);

  return isCeiling(m, band) ? `≤${level}` : `${level}`;
}

function measuredBefore(reading: AnalyzerReading): boolean {
  const when = measuredVsChange(reading);

  return when === "before" || when === "partly before";
}
