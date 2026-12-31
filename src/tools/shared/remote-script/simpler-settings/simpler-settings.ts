// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

// A Simpler's pitch bend ranges, and turning its slices into a Drum Rack. Max's
// Live API has neither; the Producer Pal remote script reaches them through
// Live's Python API.

import {
  type Unreadable,
  askAboutDevices,
} from "#src/tools/shared/remote-script/device-batch-route.ts";
import {
  type RouteOutcome,
  settledRemoteScriptChange,
} from "#src/tools/shared/remote-script/remote-script-route.ts";
import {
  MAX_SIMPLERS_PER_CALL,
  SIMPLER_SETTINGS_ROUTES,
  type SimplerReadResult,
  type SimplerSettingsEntry,
  type SimplerToDrumRackResult,
  type SimplerWriteRequest,
  type SimplerWriteResult,
} from "#src/tools/shared/remote-script/simpler-settings/simpler-settings-contract.ts";

/** A Simpler's pitch bend ranges, in semitones. */
export interface SimplerSettings {
  /** How far the pitch wheel bends, 0-24 */
  pitchBendRange: number;
  /** MPE per-note pitch bend, 0-48 */
  notePitchBendRange: number;
}

/** What each setting came to in a write: its value read back, null when Live
 * took it but couldn't read it back, or "refused" when Live didn't take it. */
export type WrittenSimplerSettings = Record<
  keyof SimplerSettings,
  number | null | "refused"
>;

/** The settings a write changes: one or both. */
export type SimplerSettingsChange = Partial<SimplerSettings>;

const REMOTE_SCRIPT_MISSING = "the Producer Pal remote script isn't running";

/**
 * Ask the remote script for each Simpler's pitch bend ranges, a chunk of
 * Simplers at a time. Never throws: a Simpler it can't answer for carries the
 * reason.
 * @param simplers - The Simplers to ask about
 * @param deadline - The request deadline from ToolContext, if any
 * @param maxWaitMs - A shorter wait than the usual one for each call, for a
 *   caller that can do without the answer
 * @returns One answer per Simpler, in order; null when the remote script isn't
 *   running at the first call, so there is nothing to ask. If it goes missing
 *   later, the ones it hadn't answered for carry that as their reason.
 */
export function lookUpSimplerSettings(
  simplers: LiveAPI[],
  deadline: number | null | undefined,
  maxWaitMs?: number,
): Promise<Array<SimplerSettings | Unreadable> | null> {
  return askAboutDevices<SimplerReadResult, SimplerSettings>(
    {
      route: SIMPLER_SETTINGS_ROUTES.read,
      maxPerCall: MAX_SIMPLERS_PER_CALL,
      missing: REMOTE_SCRIPT_MISSING,
      entries: (result) =>
        result.simplers.map((entry) =>
          "error" in entry ? entry : settingsOf(entry),
        ),
    },
    simplers,
    deadline,
    maxWaitMs,
  );
}

/**
 * Set a Simpler's pitch bend ranges through the remote script. Never throws.
 * A write that got no answer, or failed once the request went out, comes back
 * as `stalled: "unanswered"`, since it may still have landed. One the remote
 * script refused or skipped is a plain failure: nothing changed.
 * @param simpler - The Simpler
 * @param change - The settings to change, one or both
 * @param deadline - The request deadline from ToolContext, if any
 * @param manage - Whether the caller can use ppal-manage
 * @returns What each setting came to, or why none was written
 */
export async function writeSimplerSettings(
  simpler: LiveAPI,
  change: SimplerSettingsChange,
  deadline: number | null | undefined,
  manage: boolean,
): Promise<RouteOutcome<WrittenSimplerSettings>> {
  const request: SimplerWriteRequest = { devicePath: simpler.path, ...change };
  const outcome = await changeSimpler<SimplerWriteResult>(
    SIMPLER_SETTINGS_ROUTES.write,
    request,
    deadline,
    manage,
  );

  if (!outcome.ok) {
    return { ...outcome, reason: withParamNames(outcome.reason) };
  }

  const { refused = [], ...settings } = outcome.result;
  const cameTo = (
    name: keyof SimplerSettingsEntry,
  ): number | null | "refused" =>
    refused.includes(name) ? "refused" : settings[name];

  return {
    ok: true,
    result: {
      pitchBendRange: cameTo("pitch_bend_range"),
      notePitchBendRange: cameTo("note_pitch_bend_range"),
    },
  };
}

/**
 * Replace a sliced Simpler with a Drum Rack, one pad per slice, through the
 * remote script. Never throws. Fails the same ways as
 * {@link writeSimplerSettings}.
 * @param simpler - The Simpler, in slicing mode
 * @param deadline - The request deadline from ToolContext, if any
 * @param manage - Whether the caller can use ppal-manage
 * @returns The new rack's pad count (null when it couldn't be read), or why not
 */
export function convertSimplerToDrumRack(
  simpler: LiveAPI,
  deadline: number | null | undefined,
  manage: boolean,
): Promise<RouteOutcome<SimplerToDrumRackResult>> {
  return changeSimpler<SimplerToDrumRackResult>(
    SIMPLER_SETTINGS_ROUTES.toDrumRack,
    { devicePath: simpler.path },
    deadline,
    manage,
  );
}

// --- Helpers below main exports ---

/**
 * Send one change to a Simpler. Never throws.
 * @param route - The Node route
 * @param request - What to send it
 * @param deadline - The request deadline from ToolContext, if any
 * @param manage - Whether the caller can use ppal-manage
 * @returns The route's result, or why there isn't one
 */
function changeSimpler<T>(
  route: string,
  request: object,
  deadline: number | null | undefined,
  manage: boolean,
): Promise<RouteOutcome<T>> {
  return settledRemoteScriptChange<T>(
    route,
    request,
    deadline,
    REMOTE_SCRIPT_MISSING,
    manage,
  );
}

/**
 * Put the remote script's snake_case entry in this tool's spelling.
 * @param entry - What the remote script read from one Simpler
 * @returns The settings
 */
function settingsOf(entry: SimplerSettingsEntry): SimplerSettings {
  return {
    pitchBendRange: entry.pitch_bend_range,
    notePitchBendRange: entry.note_pitch_bend_range,
  };
}

/**
 * Name the settings in the remote script's words as this tool's params do.
 * @param reason - Why the remote script wrote nothing
 * @returns The reason, in the params' names
 */
function withParamNames(reason: string): string {
  return reason
    .replaceAll("note_pitch_bend_range", "notePitchBendRange")
    .replaceAll("pitch_bend_range", "pitchBendRange");
}
