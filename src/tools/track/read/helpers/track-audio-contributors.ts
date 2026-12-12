// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { livePath } from "#src/shared/live-api-path-builders.ts";
import { groupIdOf } from "#src/tools/shared/arrangement/tracks/get-host-track-index.ts";
import {
  type BarRange,
  findListenerReading,
  LISTENER_BANDS,
  type ListenerBand,
} from "./listener-reading.ts";

/** A track's part in the mix, as its listener heard it. */
export interface Contributor {
  name: string;
  /** dBFS per band, after the faders it passes through */
  bands: Record<ListenerBand, number>;
}

interface MixTrack {
  name: string;
  /** "0" when not in a group */
  groupId: string;
  mute: boolean;
  /** Fader gain in dB */
  fader: number;
  /** dBFS per band from its listener; absent with no listener or bars */
  bands?: Record<ListenerBand, number>;
}

/**
 * The unmuted tracks with a listener that feed the mix: every track and return
 * for the main track, the tracks inside it for a group. A listener sits before
 * the fader, so the track's fader is added, and the faders of the groups
 * between it and the mix. A track inside a measured group is left out: the
 * group's listener already hears it. Pan and sends are not counted.
 * @param range - The bars to read
 * @param mixId - The compared track's id
 * @param refId - The reference's id, left out
 * @returns The contributors, or null when no track feeds the mix (it's a plain track)
 */
export function contributors(
  range: BarRange,
  mixId: string,
  refId: string,
): Contributor[] | null {
  const tracks = mixTracks(range);
  const isMain = mixId === LiveAPI.from(livePath.masterTrack()).id;
  const out: Contributor[] = [];
  let fed = isMain;

  for (const [id, track] of tracks) {
    const chain = groupsOf(track, tracks);
    const mixAt = chain.findIndex((g) => g.id === mixId);

    if (id === refId || (!isMain && mixAt < 0)) {
      continue;
    }

    fed = true;

    // Groups past the mix don't change what its listener hears.
    const groups = isMain ? chain : chain.slice(0, mixAt);
    const silent = track.mute || groups.some((g) => g.mute);
    const heldByGroup = groups.some((g) => g.bands != null);

    if (track.bands == null || silent || heldByGroup) {
      continue;
    }

    const gain = groups.reduce((sum, g) => sum + g.fader, track.fader);
    const bands = track.bands;

    out.push({
      name: track.name,
      bands: Object.fromEntries(
        LISTENER_BANDS.map((band) => [band, bands[band] + gain]),
      ) as Record<ListenerBand, number>,
    });
  }

  return fed ? out : null;
}

function mixTracks(range: BarRange): Map<string, MixTrack> {
  const set = LiveAPI.from(livePath.liveSet);
  const out = new Map<string, MixTrack>();

  for (const track of [
    ...set.getChildren("tracks"),
    ...set.getChildren("return_tracks"),
  ]) {
    const gain = Number(
      track.child("mixer_device").child("volume").getProperty("display_value"),
    );
    const bands = findListenerReading(track.getChildren("devices"), range)
      ?.reading.metrics?.absBands;

    out.set(track.id, {
      name: track.getName(),
      groupId: groupIdOf(track),
      mute: Number(track.getProperty("mute")) === 1,
      fader: Number.isFinite(gain) ? gain : -200,
      ...(bands != null && { bands }),
    });
  }

  return out;
}

// The groups a track sits in, innermost first.
function groupsOf(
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
