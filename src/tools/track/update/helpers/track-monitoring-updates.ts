// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import {
  LIVE_API_MONITORING_STATE_AUTO,
  LIVE_API_MONITORING_STATE_IN,
  LIVE_API_MONITORING_STATE_OFF,
  MONITORING_STATE,
} from "#src/tools/constants.ts";
import { isGroupTrack } from "#src/tools/shared/arrangement/tracks/tracks-inside-group.ts";
import { isFrozenTrack } from "#src/tools/shared/arrangement/tracks/frozen-track.ts";
import {
  type TargetNotes,
  noteLanded,
  refuseTargetWork,
} from "#src/tools/shared/helpers/target-notes.ts";
import { canBeArmed } from "./track-switch-updates.ts";

const MONITORING_VALUES: Record<string, number> = {
  [MONITORING_STATE.IN]: LIVE_API_MONITORING_STATE_IN,
  [MONITORING_STATE.AUTO]: LIVE_API_MONITORING_STATE_AUTO,
  [MONITORING_STATE.OFF]: LIVE_API_MONITORING_STATE_OFF,
};

/**
 * Refuse a monitoring state Live has no value for, before any track is touched.
 * @param monitoringState - The state the call sent, if any
 * @throws Error when it isn't one of in, auto, off
 */
export function validateMonitoringState(
  monitoringState: string | undefined,
): void {
  if (
    monitoringState != null &&
    !Object.hasOwn(MONITORING_VALUES, monitoringState)
  ) {
    throw new Error(
      `invalid monitoring state "${monitoringState}". Must be one of: ${Object.values(MONITORING_STATE).join(", ")}`,
    );
  }
}

/**
 * Apply monitoring state to a track. Refused on the tracks without a
 * monitoring switch.
 * @param track - Track object
 * @param monitoringState - Monitoring state value (in, auto, off), already
 *   checked by {@link validateMonitoringState}
 * @param notes - What the track's entry has to say, added to
 */
export function applyMonitoringState(
  track: LiveAPI,
  monitoringState: string | undefined,
  notes: TargetNotes,
): void {
  if (monitoringState == null) {
    return;
  }

  if (!hasMonitoring(track)) {
    refuseTargetWork(
      notes,
      ["monitoringState"],
      "monitoringState had no effect: return, main and group tracks have no monitoring",
    );

    return;
  }

  track.set("current_monitoring_state", MONITORING_VALUES[monitoringState]);
  noteLanded(notes, "monitoringState");
}

/**
 * Whether the track has a monitoring switch. Live 13 lets a return track be
 * armed, but it still has no monitoring: Live ignores a write to it. A frozen
 * track can't be armed, but Live takes its monitoring.
 * @param track - Track object
 * @returns True when monitoring can be set
 */
export function hasMonitoring(track: LiveAPI): boolean {
  return (
    (canBeArmed(track) && track.category !== "return") ||
    (isFrozenTrack(track) && !isGroupTrack(track))
  );
}
