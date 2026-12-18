// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { groupIdOf } from "#src/tools/shared/arrangement/tracks/get-host-track-index.ts";

/** What can keep a track out of a mix, at its mixer. */
export interface MixMute {
  name: string;
  mute: boolean;
  /** Silenced because another track is soloed */
  soloedOut: boolean;
}

/**
 * Why a track isn't heard in the mix right now, for the top of its audio
 * reading: a listener sits before the mute, so a muted track still reads in
 * full. Mute is read now, not when the bars played.
 * @param track - The track read
 * @param category - "regular", "return" or "master"
 * @returns The line, or nothing when the mix hears it
 */
export function notInMix(track: LiveAPI, category: string): string | undefined {
  if (category === "master") {
    return undefined;
  }

  const reason = muteReason(
    mixMuteOf(track),
    groupsOf(track).map((group) => mixMuteOf(group)),
  );

  return reason == null
    ? undefined
    : `Not in the mix right now: ${reason}. A listener hears it before the mute, so these numbers aren't what the mix gets from it.`;
}

/**
 * Why a mix doesn't hear a track: its own mute first, then a muted group
 * (innermost first), then solo. Nothing means the mix hears it.
 * @param track - The track
 * @param groups - The groups between it and the mix, innermost first
 * @returns The reason, or nothing when the mix hears it
 */
export function muteReason(
  track: MixMute,
  groups: MixMute[],
): string | undefined {
  if (track.mute) {
    return "this track is muted";
  }

  const mutedGroup = groups.find((group) => group.mute);

  if (mutedGroup != null) {
    return `its group "${mutedGroup.name}" is muted`;
  }

  if ([track, ...groups].some((t) => t.soloedOut)) {
    return "another track is soloed";
  }

  return undefined;
}

/**
 * A track's mute and solo state, as Live reports it now.
 * @param track - The track
 * @returns Its state
 */
export function mixMuteOf(track: LiveAPI): MixMute {
  return {
    name: track.getName(),
    mute: isOn(track, "mute"),
    soloedOut: isOn(track, "muted_via_solo"),
  };
}

/**
 * The groups a track sits in, innermost first.
 * @param track - The track
 * @returns The group tracks
 */
export function groupsOf(track: LiveAPI): LiveAPI[] {
  const out: LiveAPI[] = [];
  let groupId = groupIdOf(track);

  while (groupId !== "0") {
    const group = LiveAPI.from(`id ${groupId}`);

    out.push(group);
    groupId = groupIdOf(group);
  }

  return out;
}

function isOn(track: LiveAPI, property: string): boolean {
  return Number(track.getProperty(property)) === 1;
}
