// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

// What a session clip's copy to the arrangement left unwritten. With Options >
// Lock Envelopes on, Live copies the clip but none of its automation, and
// reports nothing. The Live API can't read that setting, so the lanes are
// looked at instead: a parameter whose lane was just written reads as automated
// at once.
//
// A missing lane alone doesn't prove the lock. Live also makes none for an
// envelope that never leaves the parameter's current value in the part that was
// copied, or for the mixer of a track with no instrument, so those are ruled out first.

import { livePath } from "#src/shared/live-api-path-builders.ts";
import {
  envelopeName,
  type ListedEnvelope,
  mixerParameter,
  parameterTarget,
} from "#src/tools/clip/read/helpers/clip-envelopes.ts";
import { followsArrangement } from "#src/tools/shared/arrangement/tracks/follows-arrangement.ts";
import { type SlotMap } from "#src/tools/shared/device/helpers/params/hosted-automation-slots.ts";
import { manageOffered } from "#src/tools/shared/remote-script/remote-script-setup.ts";
import {
  READ_DETAIL_MAX_WAIT_MS,
  WRITE_AFTER_READ_RESERVE_MS,
} from "#src/tools/shared/remote-script/remote-script-wait.ts";
import { envelopeRoute, type RouteOutcome } from "../envelope-route.ts";
import { type EnvelopeTrack, trackText } from "../envelope-track.ts";
import {
  ENVELOPE_ROUTES,
  type EnvelopeListResult,
  type EnvelopeReadResult,
} from "../remote-script-envelope-contract.ts";
import { type BeatSpan, envelopeMoves } from "./envelope-moves.ts";
import { mixerLaneBlocker } from "./mixer-lane-blocker.ts";

/** `automation_state` of a parameter with no lane. */
const NO_LANE = 0;

/** How far from the current value still counts as on it, as a part of the range. */
const FLAT_TOLERANCE = 1e-4;

const FLAT_REASON = "it stays at the value it already has";
const UNCHECKED_REASON =
  "couldn't check why; Options > Lock Envelopes may be on";

/** What the check needs from the call. */
export type LaneCheckContext = Partial<
  Pick<ToolContext, "deadline" | "manageAvailable" | "smallModelMode">
>;

/** What the copy left unwritten; empty when nothing, or when it can't tell. */
export interface LaneOutcome {
  /** Live copied no automation at all, as it does with Lock Envelopes on */
  locked?: true;
  /** Parameters that got no lane for another reason */
  missing?: {
    /** Names each one and says why */
    note: string;
    /** How many of the copied envelopes do have a lane */
    written: number;
  };
}

/** A copied envelope whose parameter has no lane, and that parameter's value. */
interface MissingLane {
  envelope: ListedEnvelope;
  current: number;
}

/** A session clip, still in its slot. */
interface SourceClip {
  trackIndex: number;
  /** Its scene index */
  slot: number;
  /**
   * The parts of its content that were copied, since the lane takes nothing
   * else; none for all of it. Asked for only when a lane is missing.
   */
  copiedSpans: () => BeatSpan[];
}

/**
 * Look for the lanes a session clip's copy to the arrangement should have
 * written.
 *
 * Empty when it can't tell: the remote script didn't answer, or the track plays
 * from Session, where every parameter reads as not automated. A parameter that
 * already had a lane reads the same either way, so that case isn't caught.
 * Never throws.
 * @param clip - The session clip that was copied
 * @param toTrackIndex - The track it was copied to
 * @param context - The call's deadline and who the caller is
 * @returns What was left unwritten
 */
export async function laneOutcome(
  clip: SourceClip,
  toTrackIndex: number,
  context: LaneCheckContext,
): Promise<LaneOutcome> {
  try {
    const to = LiveAPI.from(livePath.track(toTrackIndex));

    if (!followsArrangement(to)) {
      return {};
    }

    const listed = await askRoute<EnvelopeListResult>(
      ENVELOPE_ROUTES.list,
      clip,
      {},
      context,
    );

    if (!listed.ok) {
      return {};
    }

    const sameTrack = clip.trackIndex === toTrackIndex;
    // Only the mixer envelopes copy to another track, onto its own mixer.
    const copied = sameTrack
      ? listed.result.envelopes
      : listed.result.envelopes.filter(({ device }) => device == null);
    const missing = copied.flatMap((envelope) =>
      missingLane(envelope, sameTrack ? null : to),
    );

    return missing.length === 0
      ? {}
      : await explain(clip, to, missing, copied.length, context);
  } catch {
    return {};
  }
}

// --- Helpers below main exports ---

/**
 * @param envelope - An envelope the copy should have written a lane for
 * @param to - The other track it was copied to; null for the clip's own
 * @returns The envelope and its parameter's value, or nothing when it has a lane
 */
function missingLane(
  envelope: ListedEnvelope,
  to: LiveAPI | null,
): MissingLane[] {
  if (to == null) {
    const { automation_state: state, value } = envelope.parameter;

    return state === NO_LANE ? [{ envelope, current: value }] : [];
  }

  const target = mixerParameter(to, envelope.parameter_name);

  return target?.getProperty("automation_state") === NO_LANE
    ? [{ envelope, current: target.getProperty("value") as number }]
    : [];
}

/**
 * Say why each missing lane is missing. An envelope that moves, with nothing
 * else in its way, means Live copied no automation.
 * @param clip - The session clip that was copied
 * @param to - The track it was copied to
 * @param missing - The envelopes with no lane
 * @param copied - How many envelopes the copy should have written
 * @param context - The call's deadline and who the caller is
 * @returns What was left unwritten
 */
async function explain(
  clip: SourceClip,
  to: LiveAPI,
  missing: MissingLane[],
  copied: number,
  context: LaneCheckContext,
): Promise<LaneOutcome> {
  const track: EnvelopeTrack = { kind: "regular", index: clip.trackIndex };
  const mixerBlocker = mixerLaneBlocker(to);
  const wrappers = new Map<string, SlotMap | null>();
  const spans = clip.copiedSpans();
  const namesByReason = new Map<string, string[]>();
  let stalled = false;

  for (const lane of missing) {
    let reason = lane.envelope.device == null ? mixerBlocker : undefined;

    if (reason == null) {
      // The next read would stall the same way.
      const read: RouteOutcome<EnvelopeReadResult> | null = stalled
        ? null
        : await readEnvelope(clip, lane, context);

      stalled ||= read == null;

      const moves =
        read?.ok === true ? leavesCurrent(lane, read.result, spans) : null;

      if (moves === true) {
        return { locked: true };
      }

      reason = moves === false ? FLAT_REASON : UNCHECKED_REASON;
    }

    const names = namesByReason.get(reason) ?? [];

    names.push(envelopeName(track, lane.envelope, wrappers));
    namesByReason.set(reason, names);
  }

  return {
    missing: {
      note: [...namesByReason]
        .map(([why, names]) => `${names.join(", ")}: no lane written: ${why}`)
        .join("; "),
      written: copied - missing.length,
    },
  };
}

/**
 * @param clip - The session clip that was copied
 * @param lane - The envelope to read
 * @param context - The call's deadline and who the caller is
 * @returns What the read came to, or null when the next one would fail too
 */
async function readEnvelope(
  clip: SourceClip,
  lane: MissingLane,
  context: LaneCheckContext,
): Promise<RouteOutcome<EnvelopeReadResult> | null> {
  try {
    const read = await askRoute<EnvelopeReadResult>(
      ENVELOPE_ROUTES.read,
      clip,
      parameterTarget(lane.envelope),
      context,
    );

    return read.ok || (read.available && read.stalled == null) ? read : null;
  } catch {
    return null;
  }
}

/**
 * @param lane - An envelope with no lane
 * @param read - What the read route returned for it
 * @param spans - The parts of the clip that were copied
 * @returns Whether it leaves the parameter's current value there, or null when
 *   the events don't settle it
 */
function leavesCurrent(
  lane: MissingLane,
  read: EnvelopeReadResult,
  spans: readonly BeatSpan[],
): boolean | null {
  const { min, max } = lane.envelope.parameter;

  return envelopeMoves(
    read,
    { value: lane.current, tolerance: (max - min) * FLAT_TOLERANCE },
    spans,
  );
}

/**
 * Ask the remote script about the clip, waiting no longer than a detail read.
 * @param route - The Node route
 * @param clip - The session clip
 * @param target - Which of its envelopes, if only one
 * @param context - The call's deadline and who the caller is
 * @returns The route's result, or why there isn't one
 */
function askRoute<T>(
  route: string,
  clip: SourceClip,
  target: object,
  context: LaneCheckContext,
): Promise<RouteOutcome<T>> {
  return envelopeRoute<T>(
    route,
    {
      track: trackText({ kind: "regular", index: clip.trackIndex }),
      slot: clip.slot,
      ...target,
    },
    context.deadline,
    manageOffered(context),
    READ_DETAIL_MAX_WAIT_MS,
    WRITE_AFTER_READ_RESERVE_MS,
  );
}
