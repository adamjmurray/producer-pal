// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { groupIdOf } from "#src/tools/shared/arrangement/tracks/get-host-track-index.ts";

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

  const reason = muteReason(track);

  return reason == null
    ? undefined
    : `Not in the mix right now: ${reason}. A listener hears it before the mute, so these numbers aren't what the mix gets from it.`;
}

// Its own mute first, then a muted group (innermost first), then solo.
function muteReason(track: LiveAPI): string | undefined {
  if (isOn(track, "mute")) {
    return "this track is muted";
  }

  const groups = groupsOf(track);
  const mutedGroup = groups.find((group) => isOn(group, "mute"));

  if (mutedGroup != null) {
    return `its group "${mutedGroup.getName()}" is muted`;
  }

  if ([track, ...groups].some((t) => isOn(t, "muted_via_solo"))) {
    return "another track is soloed";
  }

  return undefined;
}

function groupsOf(track: LiveAPI): LiveAPI[] {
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
