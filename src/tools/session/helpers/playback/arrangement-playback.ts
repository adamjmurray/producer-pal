// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { LIVE_FLOAT_EPSILON } from "#src/shared/config.ts";
import { abletonBeatsToBarBeat } from "#src/notation/barbeat/time/barbeat-time.ts";
import {
  paramNamesSomething,
  refuseNamedTwice,
} from "#src/tools/shared/helpers/param-presence.ts";
import {
  type LoopWrite,
  planArrangementLoop,
  writeArrangementLoop,
} from "./arrangement-loop.ts";
import {
  locatorPosition,
  locatorRef,
  songPositionToBeats,
} from "#src/tools/shared/locator/song-position.ts";
import { songMeter } from "#src/tools/shared/validation/helpers/song-meter.ts";
import { pathField } from "#src/tools/shared/validation/object-path-for-api.ts";
import { canBeArmed } from "#src/tools/track/update/helpers/track-switch-updates.ts";
import { reachRecordingStart, type RecordingStart } from "./recording-start.ts";
import { type PlaybackState } from "./scene-playback.ts";
import {
  type PlayingSessionClip,
  playingSessionClips,
} from "./session-clips/playing-session-clips.ts";
import { CLIPS_STOPPED } from "./session-clips/session-clip-writes.ts";

/** What a timeline write actually landed. */
export interface TimelineWrites {
  /** The start position in beats, or undefined when the call named none. */
  startTimeBeats?: number;
  /** Whether the loop was written — a refused loop plan writes nothing. */
  wroteLoop: boolean;
}

/** The loop fields a playback result can carry, by the names the schema publishes. */
interface LoopReport {
  loop?: boolean;
  loopStart?: string;
  loopEnd?: string;
}

/** The params that address the arrangement timeline: the start position and the loop. */
export interface ArrangementParams {
  startTime?: string;
  loop?: boolean;
  loopStart?: string;
  loopEnd?: string;
  /** The param the caller wrote each position in, where it wasn't its own */
  sentAs?: Partial<Record<TimelinePosition, string>>;
}

/** A song position param. */
export type TimelinePosition = "startTime" | "loopStart" | "loopEnd";

/** The retired params that spelled a position's locator half on its own. */
export interface LegacyLocatorParams {
  startLocator?: string;
  loopStartLocator?: string;
  loopEndLocator?: string;
}

/** Each retired locator param, and the position param it folds into. */
const LOCATOR_PARAM_PAIRS = [
  ["startTime", "startLocator"],
  ["loopStart", "loopStartLocator"],
  ["loopEnd", "loopEndLocator"],
] as const;

/** The action that plays the arrangement, named in a few places. */
export const PLAY_ARRANGEMENT = "play-arrangement";

/**
 * The loop fields a playback result carries.
 *
 * A written `live_set loop` still reads back as its old value until about 25 ms
 * after the request returns, and V8 can't wait for it. So a call that wrote the
 * loop reports only what the caller didn't say: the end that slid because they
 * named the other, and the bounds a play-arrangement will loop over. A call
 * that wrote none of it reads the loop off the Live Set, which is stale only if
 * a parallel tool call wrote it inside the window.
 * @param liveSet - The live_set LiveAPI object
 * @param action - The playback action that just ran
 * @param timeline - The timeline params, with locators already folded in
 * @param wroteLoop - Whether the loop was written; a refused plan writes nothing
 * @returns The loop fields for the result, empty when it has nothing to say
 */
export function reportArrangementLoop(
  liveSet: LiveAPI,
  action: string,
  timeline: ArrangementParams,
  wroteLoop: boolean,
): LoopReport {
  const { loop, loopStart, loopEnd } = timeline;
  const obeysLoop = action === PLAY_ARRANGEMENT;

  // A refused loop lands nothing, so its params say nothing about the Set — the
  // call is one that left the loop alone, whatever it asked for.
  if (!wroteLoop) {
    if (!obeysLoop) {
      return {};
    }

    const loopEnabled = (liveSet.getProperty("loop") as number) > 0;

    // Bounds a loop that's off won't use aren't worth the tokens.
    return loopEnabled
      ? { loop: true, ...loopBounds(liveSet) }
      : { loop: false };
  }

  // Naming one end slides the loop, so the end the caller didn't name moved.
  // Otherwise the bounds are news only where the playback obeys them.
  const namedStart = loopStart != null;
  const namedEnd = loopEnd != null;
  const worthReporting =
    namedStart !== namedEnd || (obeysLoop && loop !== false);
  const reportsStart = !namedStart && worthReporting;
  const reportsEnd = !namedEnd && worthReporting;

  if (!reportsStart && !reportsEnd) {
    return {};
  }

  const bounds = loopBounds(liveSet);

  return {
    ...(reportsStart && { loopStart: bounds.loopStart }),
    ...(reportsEnd && { loopEnd: bounds.loopEnd }),
  };
}

/**
 * The loop's bounds in bar|beat. `loop_start` and `loop_length` do read back
 * inside the request that wrote them, unlike `loop` itself.
 * @param liveSet - The live_set LiveAPI object
 * @returns The loop's two ends
 */
function loopBounds(liveSet: LiveAPI): {
  loopStart: string;
  loopEnd: string;
} {
  const { numerator: timeSigNumerator, denominator: timeSigDenominator } =
    songMeter();
  const startBeats = liveSet.getProperty("loop_start") as number;
  const lengthBeats = liveSet.getProperty("loop_length") as number;

  return {
    loopStart: abletonBeatsToBarBeat(
      startBeats,
      timeSigNumerator,
      timeSigDenominator,
    ),
    loopEnd: abletonBeatsToBarBeat(
      startBeats + lengthBeats,
      timeSigNumerator,
      timeSigDenominator,
    ),
  };
}

/** The timeline as the call asks for it, resolved and checked, not yet written. */
export interface TimelinePlan {
  /** The start position in beats, or undefined when the call names none */
  startTimeBeats?: number;
  loop: LoopWrite | null;
}

/**
 * Resolve the arrangement timeline, writing nothing: a start position or loop
 * bound that can't be read throws here, before the call has changed anything.
 * @param liveSet - The live_set LiveAPI object
 * @param timeline - The timeline params, with locators already folded in
 * @returns What to write
 */
export function planArrangementTimeline(
  liveSet: LiveAPI,
  timeline: ArrangementParams,
): TimelinePlan {
  return {
    startTimeBeats: resolveStartTime(liveSet, timeline),
    loop: planArrangementLoop(liveSet, timeline),
  };
}

/**
 * Write the arrangement timeline: the start position and the loop.
 * @param liveSet - The live_set LiveAPI object
 * @param plan - What {@link planArrangementTimeline} resolved
 * @param landed - Records what has changed Live, for an error later in the call
 * @param recording - For a call that records, which has to start where it asked
 * @returns What the write landed, which a refused loop plan changes
 * @throws Error when a recording can't start where it asked; nothing is written
 */
export function writeArrangementTimeline(
  liveSet: LiveAPI,
  plan: TimelinePlan,
  landed: (phrase: string) => void,
  recording?: RecordingStart | false,
): TimelineWrites {
  const { startTimeBeats } = plan;

  if (startTimeBeats != null) {
    if (recording) {
      reachRecordingStart(liveSet, startTimeBeats, recording);
    } else {
      liveSet.set("start_time", startTimeBeats);
    }

    landed("start time");
  }

  const wroteLoop =
    plan.loop != null && writeArrangementLoop(liveSet, plan.loop, landed);

  return { startTimeBeats, wroteLoop };
}

/**
 * Read the arrangement start position back after the action, and report it only
 * when it is news: one the caller didn't write, one Live didn't put where they
 * asked, or one a `loc:` name resolved to. play-arrangement always reads it,
 * because that is where playback just began.
 * @param liveSet - The live_set LiveAPI object
 * @param action - The playback action that just ran
 * @param wrote - The start position the call sent, and the beat it resolved to
 * @returns The start position in bar|beat, or undefined when it says nothing
 */
export function readStartTime(
  liveSet: LiveAPI,
  action: string,
  wrote: TimelineWrites & { startTime?: string },
): string | undefined {
  const { startTime, startTimeBeats } = wrote;

  if (startTimeBeats == null && action !== PLAY_ARRANGEMENT) {
    return undefined;
  }

  const { numerator: timeSigNumerator, denominator: timeSigDenominator } =
    songMeter();
  const beats = liveSet.getProperty("start_time") as number;
  // A locator resolved to a bar the caller has never seen, so it always
  // reports. A bar|beat they wrote themselves reports only when Live moved it:
  // the margin is for the 32-bit float Live stores, far below one tick.
  const landedWhereAsked =
    startTimeBeats != null &&
    locatorRef(startTime ?? "") == null &&
    Math.abs(beats - startTimeBeats) < LIVE_FLOAT_EPSILON;

  return landedWhereAsked
    ? undefined
    : abletonBeatsToBarBeat(beats, timeSigNumerator, timeSigDenominator);
}

/**
 * Fold the retired `*Locator` params into the position they belong to. A song
 * position has one spelling now: a bar|beat, or `loc:<name>`.
 * @param params - The timeline params as the caller sent them
 * @returns The same timeline with each locator half folded in
 */
export function foldLocatorParams(
  params: ArrangementParams & LegacyLocatorParams,
): ArrangementParams {
  const folded: ArrangementParams = {
    startTime: params.startTime,
    loop: params.loop,
    loopStart: params.loopStart,
    loopEnd: params.loopEnd,
  };

  for (const [position, legacy] of LOCATOR_PARAM_PAIRS) {
    const locator = params[legacy];

    // A blank, or the word "null", is a param left out.
    if (!paramNamesSomething(locator)) {
      continue;
    }

    // Never pick one: the two params name the same position, so a caller who
    // sent both told us two different things about it.
    refuseNamedTwice({
      param: position,
      value: folded[position],
      noun: "position",
      also: { [legacy]: locator },
      hint: `${legacy} is deprecated`,
    });

    folded[position] = locatorPosition(String(locator));
    // A refusal names the locator param the caller sent, not this one.
    folded.sentAs = { ...folded.sentAs, [position]: legacy };
  }

  return folded;
}

/**
 * Resolve the arrangement start position, as the beat the next play begins at.
 * @param liveSet - The live_set LiveAPI object
 * @param params - The timeline params
 * @param params.startTime - Song position, bar|beat or `loc:<name>`
 * @param params.sentAs - The param the caller wrote it in, if not startTime
 * @returns The start position in beats, or undefined when none was given
 */
function resolveStartTime(
  liveSet: LiveAPI,
  { startTime, sentAs }: ArrangementParams,
): number | undefined {
  if (startTime == null) {
    return undefined;
  }

  const { numerator: timeSigNumerator, denominator: timeSigDenominator } =
    songMeter();

  return songPositionToBeats(liveSet, startTime, {
    paramName: sentAs?.startTime ?? "startTime",
    timeSigNumerator,
    timeSigDenominator,
  });
}

/**
 * Handle playing the arrangement view. Playback begins at the arrangement
 * start position, which the caller sets with startTime or leaves as it is.
 * @param liveSet - LiveAPI instance for live_set
 * @param landed - Records what has changed Live, for an error later in the call
 * @returns Updated playback state
 */
export function handlePlayArrangement(
  liveSet: LiveAPI,
  landed: (phrase: string) => void,
): PlaybackState {
  liveSet.set("back_to_arranger", 0);
  liveSet.call("start_playing");
  landed("transport started");

  return { isPlaying: true };
}

/** A track a recording takes in, as the result names it. */
export interface ArmedTrack {
  id: string;
  path?: string;
}

/** What a play-arrangement that records says about it. */
export interface RecordingReport {
  record: true;
  armed: ArmedTrack[];
  /** The session clips it stopped, whose sound isn't in the take; unset for none */
  stoppedSessionClips?: PlayingSessionClip[];
}

/** What a play-arrangement says about recording. */
export type RecordReport = RecordingReport | { record: false };

/**
 * End a running take, for a play-arrangement that doesn't record. Live clears
 * record_mode only when the transport stops, so the play would otherwise record
 * a new take over what is at its start position.
 * @param liveSet - LiveAPI instance for live_set
 * @param action - The playback action; any other leaves recording alone
 * @param landed - Records what has changed Live, for an error later in the call
 * @returns The report, or undefined when nothing was turned off
 */
export function endArrangementRecording(
  liveSet: LiveAPI,
  action: string,
  landed: (phrase: string) => void,
): RecordReport | undefined {
  if (action !== PLAY_ARRANGEMENT || !isArrangementRecordOn(liveSet)) {
    return undefined;
  }

  liveSet.set("record_mode", 0);
  landed("arrangement record off");

  return { record: false };
}

/**
 * @param liveSet - LiveAPI instance for live_set
 * @returns Whether Live's arrangement record is on, playing or not
 */
export function isArrangementRecordOn(liveSet: LiveAPI): boolean {
  return (liveSet.getProperty("record_mode") as number) > 0;
}

/**
 * What a recording takes in and what it is about to stop, read before anything
 * is written.
 * @param liveSet - LiveAPI instance for live_set
 * @returns The report
 */
export function planRecording(liveSet: LiveAPI): RecordingReport {
  const tracks = [
    ...liveSet.getChildren("tracks"),
    ...liveSet.getChildren("return_tracks"),
  ];
  const playing = playingSessionClips(liveSet, tracks);

  return {
    record: true,
    armed: armedTracks(tracks),
    ...(playing.length > 0 && { stoppedSessionClips: playing }),
  };
}

/**
 * The tracks a recording takes in: every one that can be armed and is.
 * @param tracks - The Set's regular and return tracks, in Set order
 * @returns The armed tracks, in the same order
 */
function armedTracks(tracks: LiveAPI[]): ArmedTrack[] {
  return tracks
    .filter(
      // Reading arm on a track that can't be armed warns.
      (track) => canBeArmed(track) && (track.getProperty("arm") as number) > 0,
    )
    .map((track) => ({ id: track.id, ...pathField(track) }));
}

/**
 * Refuses record while Live's count-in is on: the transport counts in with
 * is_playing 0 and the playhead still, so an endTime stop gives up and the
 * recording runs on. The API can't turn count-in off.
 * @param liveSet - LiveAPI instance for live_set
 * @throws Error when count-in is on
 */
export function refuseRecordWithCountIn(liveSet: LiveAPI): void {
  if ((liveSet.getProperty("count_in_duration") as number) > 0) {
    throw new Error(
      "record can't start with Count-In on in Live: the transport counts in without playing. Ask the user to set Count-In to None (Settings > Record, Warp & Launch), or drop record",
    );
  }
}

/**
 * Record into the arrangement from the start position, which the timeline
 * write has already set. Live clears record_mode itself when the transport
 * stops.
 * @param liveSet - LiveAPI instance for live_set
 * @param recording - What {@link planRecording} read
 * @param landed - Records what has changed Live, for an error later in the call
 * @returns Updated playback state
 */
export function startArrangementRecording(
  liveSet: LiveAPI,
  recording: RecordingReport,
  landed: (phrase: string) => void,
): PlaybackState {
  // Stops session clips. Left playing, Live would write them into the
  // arrangement, over what the user has on those tracks.
  liveSet.set("back_to_arranger", 0);

  if (recording.stoppedSessionClips?.some(({ id }) => id != null)) {
    landed(CLIPS_STOPPED);
  }

  liveSet.set("record_mode", 1);
  landed("arrangement record on");
  // Always start_playing, in this same request: record_mode alone starts
  // nothing when Live's "Start Transport with Record" is off, and punches in at
  // the playhead when playing. A start in a later request leaves a stray take,
  // and stopping first leaves record_mode stuck on with nothing recorded.
  liveSet.call("start_playing");
  landed("recording started");

  return { isPlaying: true };
}
