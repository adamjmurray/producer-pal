// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import {
  automationOverriddenDetail,
  overridesActivator,
} from "#src/tools/shared/arrangement/tracks/automation-override.ts";
import {
  isFrozenTrack,
  UNFREEZE_ADVICE,
} from "#src/tools/shared/arrangement/tracks/frozen-track.ts";
import {
  type TargetNotes,
  noteLanded,
  noteTarget,
  refuseTargetWork,
} from "#src/tools/shared/helpers/target-notes.ts";

/** The on/off switches a call can set on a track. */
export interface TrackSwitches {
  mute?: boolean;
  solo?: boolean;
  arm?: boolean;
}

/**
 * Set a track's mute, solo and arm, skipping the ones it doesn't have: the main
 * track has no mute or solo, and only an armable track takes arm. An arm that
 * didn't take is refused on the entry.
 * @param track - Track object
 * @param switches - The switches the call sent
 * @param notes - What the track's entry has to say, added to
 */
export function applyTrackSwitches(
  track: LiveAPI,
  switches: TrackSwitches,
  notes: TargetNotes,
): void {
  const { mute, solo, arm } = switches;
  const isMain = track.category === "master";
  const armable = arm != null && canBeArmed(track);

  if (isMain) {
    noteMissingSwitches(
      notes,
      { mute, solo },
      "the main track has no mute or solo",
    );
  }

  if (arm != null && !armable) {
    noteMissingSwitches(notes, { arm }, cantArmReason(track, arm));
  }

  const write = (): void => {
    track.setAll(
      {
        mute: isMain ? undefined : mute,
        solo: isMain ? undefined : solo,
      },
      (property) => noteLanded(notes, property),
    );
  };

  // Mute drives the track activator, which can carry an arrangement lane.
  if (mute != null && !isMain) {
    if (overridesActivator(track, "track_activator", write)) {
      noteTarget(notes, automationOverriddenDetail("mute"));
    }
  } else {
    write();
  }

  if (armable) {
    const failure = writeArm(track, arm);

    if (failure == null) {
      noteLanded(notes, "arm");
    } else {
      refuseTargetWork(notes, ["arm"], `arm had no effect: ${failure}`);
    }
  }
}

/**
 * Arm or disarm a track, then read it back: with no audio input device, Live
 * says an audio track can be armed but ignores the write.
 * @param track - A track Live says can be armed (see canBeArmed)
 * @param arm - Whether to arm it
 * @returns Why it didn't take, or null when it did
 */
export function writeArm(track: LiveAPI, arm: boolean): string | null {
  track.set("arm", arm);

  if ((track.getProperty("arm") as number) > 0 === arm) {
    return null;
  }

  if (!arm) {
    return "the track stayed armed";
  }

  const isAudioTrack =
    track.category === "regular" &&
    (track.getProperty("has_midi_input") as number) === 0;

  return isAudioTrack
    ? "the track stayed unarmed, probably because no audio input device is selected in Live's audio settings"
    : "the track stayed unarmed";
}

/**
 * Why Live won't arm this track. Names only the track's own kind: which kinds
 * can't be armed differs by Live version (a return track can from Live 13).
 * @param track - A track Live can't arm
 * @param arm - Whether the call asked to arm it, so a fix is worth naming
 * @returns The reason
 */
export function cantArmReason(track: LiveAPI, arm: boolean): string {
  if (track.category === "master") {
    return "the main track can't be armed";
  }

  if (track.category === "return") {
    return "a return track can't be armed";
  }

  if ((track.getProperty("is_foldable") as number) > 0) {
    return "a group track can't be armed";
  }

  if (isFrozenTrack(track)) {
    return arm
      ? `the track is frozen; ${UNFREEZE_ADVICE}`
      : "the track is frozen";
  }

  return "this track can't be armed";
}

/**
 * Say why switches the track doesn't have weren't written. Asking for on is
 * refused; asking for off already holds, so it is only noted.
 * @param notes - What the track's entry has to say, added to
 * @param switches - The switches the track doesn't have, as the call sent them
 * @param why - Why the track doesn't have them
 */
function noteMissingSwitches(
  notes: TargetNotes,
  switches: TrackSwitches,
  why: string,
): void {
  const sent = Object.entries(switches).filter(([, value]) => value != null);
  const on = sent.filter(([, value]) => value === true).map(([key]) => key);
  const off = sent.filter(([, value]) => value === false).map(([key]) => key);

  if (on.length > 0) {
    refuseTargetWork(notes, on, `${on.join(" and ")} had no effect: ${why}`);
  }

  if (off.length > 0) {
    noteTarget(notes, `${off.join(" and ")} already off: ${why}`);
  }
}

/**
 * Whether Live lets this track be armed. Main and group tracks can't be, nor
 * return tracks before Live 13.
 * @param track - Track object
 * @returns True when the track can be armed
 */
export function canBeArmed(track: LiveAPI): boolean {
  return (track.getProperty("can_be_armed") as number) > 0;
}
