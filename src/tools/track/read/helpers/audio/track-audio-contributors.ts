// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { livePath } from "#src/shared/live-api-path-builders.ts";
import { groupIdOf } from "#src/tools/shared/arrangement/tracks/get-host-track-index.ts";
import { isFrozenTrack } from "#src/tools/shared/arrangement/tracks/frozen-track.ts";
import {
  panStage,
  type PanStage,
  type SidePower,
  throughMixer,
} from "./live-pan-law.ts";
import {
  type AudioMetrics,
  type BarRange,
  findAnalyzerReading,
  ANALYZER_BANDS,
  type AnalyzerBand,
} from "./analyzer-reading.ts";
import { type MixMute, mixMuteOf, muteReason } from "./not-in-mix.ts";

/** A track's part in the mix, as its analyzer measured it. */
export interface Contributor {
  name: string;
  /** Mid dBFS per band, after the faders and pans it passes through */
  bands: Record<AnalyzerBand, number>;
  /** Power per band and side after them; absent from older analyzers */
  sides?: Record<AnalyzerBand, SidePower>;
}

/** A part whose analyzer sent left and right. */
export type PerSideContributor = Contributor &
  Required<Pick<Contributor, "sides">>;

/** The tracks that feed a mix. */
export interface MixParts {
  parts: Contributor[];
  /** Tracks it hears whose part wasn't measured */
  unmeasured: string[];
  /** Tracks it hears that are frozen, so their analyzer can't measure them */
  frozen: string[];
}

interface MixTrack extends MixMute {
  /** "0" when not in a group */
  groupId: string;
  /** Whether it sends out audio (a MIDI track with no instrument doesn't) */
  audio: boolean;
  /** Fader gain in dB */
  fader: number;
  pan: PanStage;
  /** Its analyzer's numbers; absent with no analyzer or bars */
  metrics?: AudioMetrics;
  frozen: boolean;
}

/**
 * The tracks with an analyzer that the mix hears: every track and return for
 * the main track, the tracks inside it for a group. One muted or silenced by a
 * solo, itself or a group between it and the mix, is left out. An analyzer sits
 * before the mixer, so the track's fader and pan are applied, then those of
 * the groups between it and the mix. A track inside a measured group is left
 * out: the group's analyzer already measures it. A group with no analyzer is
 * counted through its members. Sends are not counted.
 * @param range - The bars to read
 * @param mixId - The mix's track id
 * @param refId - A reference's id, left out
 * @returns The contributors, or null when no track feeds the mix (it's a plain track)
 */
export function contributors(
  range: BarRange,
  mixId: string,
  refId: string,
): MixParts | null {
  const tracks = mixTracks(range);
  const groupIds = new Set([...tracks.values()].map((t) => t.groupId));
  const isMain = mixId === LiveAPI.from(livePath.masterTrack()).id;
  const out: Contributor[] = [];
  const unmeasured: string[] = [];
  const frozen: string[] = [];
  let fed = isMain;

  for (const [id, track] of tracks) {
    const chain = mixGroupsOf(track, tracks);
    const mixAt = chain.findIndex((g) => g.id === mixId);

    if (id === refId || (!isMain && mixAt < 0)) {
      continue;
    }

    fed = true;

    // Groups past the mix don't change what its analyzer measures.
    const groups = isMain ? chain : chain.slice(0, mixAt);
    const silent = muteReason(track, groups) != null;
    const heldByGroup = groups.some((g) => g.metrics != null);

    if (silent || heldByGroup || !track.audio) {
      continue;
    }

    if (track.metrics != null) {
      out.push(throughMixers(track.name, track.metrics, [track, ...groups]));
    } else if (!groupIds.has(id)) {
      // An unmeasured group's members are counted or named on their own.
      (track.frozen ? frozen : unmeasured).push(track.name);
    }
  }

  return fed ? { parts: out, unmeasured, frozen } : null;
}

/**
 * Each part's share of a band, biggest first: by both sides' power, or by mid
 * when any analyzer predates per-side bands, so every part is weighed the same
 * way.
 * @param parts - The parts of a mix
 * @param band - The band
 * @returns Each part's name and share, 0 to 1; all 0 when the parts are silent
 */
export function rankContributors(
  parts: Contributor[],
  band: AnalyzerBand,
): [name: string, share: number][] {
  return allPerSide(parts)
    ? rankBy(parts, ({ sides }) => sides[band].l + sides[band].r)
    : rankBy(parts, ({ bands }) => 10 ** (bands[band] / 10));
}

/**
 * Each part's share of one side of a band, biggest first.
 * @param parts - The parts of a mix, all with their sides
 * @param band - The band
 * @param side - Left or right
 * @returns Each part's name and share, 0 to 1; all 0 when the parts are silent
 */
export function rankSideContributors(
  parts: PerSideContributor[],
  band: AnalyzerBand,
  side: "l" | "r",
): [name: string, share: number][] {
  return rankBy(parts, ({ sides }) => sides[band][side]);
}

/**
 * @param parts - The parts of a mix
 * @returns Whether every part has its left and right power
 */
export function allPerSide(
  parts: Contributor[],
): parts is PerSideContributor[] {
  return parts.every((p) => p.sides != null);
}

// Split pans can cancel every part to exactly 0, so the sum is kept above it.
function rankBy<T extends Contributor>(
  parts: T[],
  power: (part: T) => number,
): [string, number][] {
  const powers = parts.map((p) => [p.name, power(p)] as [string, number]);
  const sum = powers.reduce((acc, [, p]) => acc + p, 0);

  return powers
    .map(
      ([name, p]) =>
        [name, p / Math.max(sum, Number.MIN_VALUE)] as [string, number],
    )
    .toSorted((x, y) => y[1] - x[1]);
}

// A track's bands after its mixer and its groups', innermost first.
function throughMixers(
  name: string,
  m: AudioMetrics,
  mixers: MixTrack[],
): Contributor {
  const { bandsL, bandsR, bandCorr } = m;

  if (bandsL == null || bandsR == null || bandCorr == null) {
    // An analyzer from before per-side bands: only the faders can be applied.
    const gain = mixers.reduce((sum, g) => sum + g.fader, 0);

    return {
      name,
      bands: mapBands((band) => m.absBands[band] + gain),
    };
  }

  const sides = mapBands((band) => {
    const l = 10 ** (bandsL[band] / 10);
    const r = 10 ** (bandsR[band] / 10);
    const start = { l, r, lr: bandCorr[band] * Math.sqrt(l * r) };

    return mixers.reduce((p, g) => throughMixer(p, g.pan, g.fader), start);
  });

  return {
    name,
    // Mid is half of left plus right, so its power is a quarter of theirs.
    bands: mapBands((band) => {
      const { l, r, lr } = sides[band];

      return dbOf((l + r + 2 * lr) / 4);
    }),
    sides,
  };
}

function mapBands<T>(fn: (band: AnalyzerBand) => T): Record<AnalyzerBand, T> {
  return Object.fromEntries(
    ANALYZER_BANDS.map((band) => [band, fn(band)]),
  ) as Record<AnalyzerBand, T>;
}

// Floored at -200 dB, like the analyzer's own readings.
function dbOf(power: number): number {
  return 10 * Math.log10(Math.max(power, 1e-20));
}

function mixTracks(range: BarRange): Map<string, MixTrack> {
  const set = LiveAPI.from(livePath.liveSet);
  const out = new Map<string, MixTrack>();

  for (const track of [
    ...set.getChildren("tracks"),
    ...set.getChildren("return_tracks"),
  ]) {
    const mixer = track.child("mixer_device");
    const gain = Number(mixer.child("volume").getProperty("display_value"));
    // A frozen track sounds while its analyzer reads silence.
    const frozen = isFrozenTrack(track);
    const metrics = frozen
      ? undefined
      : findAnalyzerReading(track.getChildren("devices"), range)?.reading
          .metrics;

    out.set(track.id, {
      ...mixMuteOf(track),
      groupId: groupIdOf(track),
      // Unknown counts as audio: only a MIDI track with no instrument says 0.
      audio: Number(track.getProperty("has_audio_output")) !== 0,
      fader: Number.isFinite(gain) ? gain : -200,
      pan: panStage(mixer),
      frozen,
      ...(metrics != null && { metrics }),
    });
  }

  return out;
}

// The groups a track sits in, innermost first.
function mixGroupsOf(
  track: MixTrack,
  tracks: Map<string, MixTrack>,
): (MixTrack & { id: string })[] {
  const out: (MixTrack & { id: string })[] = [];
  let groupId = track.groupId;

  while (groupId !== "0") {
    const group = tracks.get(groupId);

    if (group == null) {
      break;
    }

    out.push({ ...group, id: groupId });
    groupId = group.groupId;
  }

  return out;
}
