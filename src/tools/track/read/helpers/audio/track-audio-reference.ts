// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { livePath } from "#src/shared/live-api-path-builders.ts";
import { isFrozenTrack } from "#src/tools/shared/arrangement/tracks/frozen-track.ts";
import { trackApiAtPath } from "#src/tools/shared/validation/path-target-lookup.ts";
import {
  type AudioMetrics,
  type BarRange,
  barsMeasured,
  noBarsMessage,
  findAnalyzerReading,
  FROZEN_UNMEASURED,
  isCeiling,
  ANALYZER_BANDS,
  type AnalyzerBand,
  parseBarRange,
  playBars,
  SILENCE_LUFS,
} from "./analyzer-reading.ts";
import { groupsOf, mixMuteOf, muteReason } from "./not-in-mix.ts";
import {
  type Contributor,
  contributors,
  rankContributors,
} from "./track-audio-contributors.ts";
import { notCountedLines } from "./track-audio-shares.ts";

const BAND_RANGES: Record<AnalyzerBand, string> = {
  sub: "20-60 Hz",
  bass: "60-250 Hz",
  lmid: "250-500 Hz",
  mid: "500 Hz-2 kHz",
  pres: "2-4 kHz",
  bril: "4-6 kHz",
  air: "6-20 kHz",
};

/** A band differs from the reference when it is off by this much, level-matched. */
const BAND_LIMIT_DB = 1.5;

/** How many contributors to name per band. */
const TOP_CONTRIBUTORS = 3;

/**
 * Compare a track (the mix) with a reference track's analyzer: which bands
 * differ, level-matched by the median band shift, and which tracks make up
 * most of each such band.
 * @param mixId - The mix's track id
 * @param mine - The mix's numbers
 * @param range - The mix's bars
 * @param ref - The reference
 * @param ref.path - Path of the reference track
 * @param ref.param - The param the path was sent under
 * @param ref.range - The reference's bars; default the mix's
 * @param canPlay - Whether the caller can use ppal-playback
 * @returns Lines to add to the audio report
 */
export function compareToReference(
  mixId: string,
  mine: AudioMetrics,
  range: BarRange,
  {
    path: reference,
    param,
    range: referenceRange,
  }: { path: string; param: string; range?: string },
  canPlay: boolean,
): string {
  const [rFrom, rTo] = parseBarRange(referenceRange) ?? range;
  let refTrack: LiveAPI;

  try {
    refTrack = trackApiAtPath(reference, param);
  } catch (error) {
    return (error as Error).message;
  }

  if (isFrozenTrack(refTrack)) {
    return `Reference ${reference}: ${FROZEN_UNMEASURED}`;
  }

  const analyzer = findAnalyzerReading(refTrack.getChildren("devices"), [
    rFrom,
    rTo,
  ]);

  const problems = [
    ...(mixHearsReference(mixId, refTrack)
      ? [
          `Reference ${reference} isn't muted, so this track includes it: mute it.`,
        ]
      : []),
    ...(analyzer == null
      ? [
          `No analyzer on reference ${reference}: ask the user before adding one there.`,
        ]
      : []),
  ];

  if (problems.length > 0 || analyzer == null) {
    return [...problems, `Then ${playBars(canPlay, "the reference")}.`].join(
      " ",
    );
  }

  // The reference isn't the mix, so when it was measured doesn't matter.
  const measured = barsMeasured(analyzer.reading, "none");
  const ref = analyzer.reading.metrics;

  if (ref == null) {
    return `Reference ${noBarsMessage(analyzer.reading, canPlay)}`;
  }

  if (ref.lufs < SILENCE_LUFS) {
    return `Reference ${reference} ${measured} is silent. Set analysisReferenceRange to bars where it has audio.`;
  }

  if (mine.lufs < SILENCE_LUFS) {
    return `Nothing to compare with reference ${reference}: this track is silent in these bars. Set analysisRange to bars where it has audio.`;
  }

  const lines = [
    `vs reference ${reference} ${measured}: lufs ${mine.lufs} vs ${ref.lufs}, peak ${mine.peak} vs ${ref.peak}, crest ${mine.crest} vs ${ref.crest}.`,
  ];
  const flagged = differingBands(mine, ref);

  if (flagged.length === 0) {
    lines.push(
      `Bands vs reference (level-matched): no band differs by ${BAND_LIMIT_DB} dB or more.`,
    );

    return lines.join("\n");
  }

  const mix = contributors(range, mixId, refTrack.id);

  for (const [band, diff, atLeast] of flagged) {
    const sign = diff > 0 ? "+" : "";
    const more = atLeast ? " (or more)" : "";
    const who = mix == null ? "" : ` ${shares(mix.parts, band)}`;

    lines.push(
      `${BAND_RANGES[band]}: ${sign}${diff} dB${more} vs reference (level-matched).${who}`,
    );
  }

  if (mix == null) {
    lines.push("To see which tracks are behind a band, compare mt or a group.");
  } else {
    lines.push(...notCountedLines(mix));
  }

  return lines.join("\n");
}

// Whether the mix hears the reference: the mix is the main track or a group
// the reference is in, and nothing on the way is muted or silenced by a solo.
// Output routing isn't checked.
function mixHearsReference(mixId: string, refTrack: LiveAPI): boolean {
  const chain = groupsOf(refTrack);
  const mixAt = chain.findIndex((group) => group.id === mixId);

  if (mixAt < 0 && mixId !== LiveAPI.from(livePath.masterTrack()).id) {
    return false;
  }

  const between = mixAt < 0 ? chain : chain.slice(0, mixAt);

  return (
    muteReason(
      mixMuteOf(refTrack),
      between.map((group) => mixMuteOf(group)),
    ) == null
  );
}

// Bands that differ after level-matching. Matching by the median band shift
// leaves the one band that's off standing out; matching by total level lets a
// loud band drag every other one with it.
//
// A ceiling's true level is that or quieter. A band that is a ceiling on both
// sides is left out: the gap is mostly leakage. With one ceiling, a gap away
// from it can only be bigger (`atLeast`); a gap toward it can't be trusted.
function differingBands(
  mine: AudioMetrics,
  ref: AudioMetrics,
): [band: AnalyzerBand, diff: number, atLeast: boolean][] {
  const shifts = ANALYZER_BANDS.map(
    (band) => mine.absBands[band] - ref.absBands[band],
  );
  const sorted = shifts.toSorted((x, y) => x - y);
  const median = sorted[Math.floor(sorted.length / 2)] as number;
  const out: [AnalyzerBand, number, boolean][] = [];

  for (const [i, band] of ANALYZER_BANDS.entries()) {
    const diff = Math.round(((shifts[i] as number) - median) * 10) / 10;
    const mineCeiling = isCeiling(mine, band);
    const refCeiling = isCeiling(ref, band);
    const trusted =
      !(mineCeiling && refCeiling) &&
      !(mineCeiling && diff > 0) &&
      !(refCeiling && diff < 0);

    if (Math.abs(diff) >= BAND_LIMIT_DB && trusted) {
      out.push([band, diff, mineCeiling || refCeiling]);
    }
  }

  return out;
}

function shares(parts: Contributor[], band: AnalyzerBand): string {
  if (parts.length === 0) {
    return "No track in the mix has a reading, so none can be named.";
  }

  const top = rankContributors(parts, band)
    .slice(0, TOP_CONTRIBUTORS)
    .map(([name, share]) => `${name} ${Math.round(100 * share)}%`);

  return `Biggest contributors in the mix: ${top.join(", ")}.`;
}
