// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { errorMessage } from "#src/shared/error-message.ts";
import { returnTrackRename } from "#src/tools/track/helpers/return-track-rename.ts";
import { joinDetails } from "#src/tools/shared/helpers/entry-details.ts";
import { landedColor } from "#src/tools/shared/helpers/landed-color.ts";
import {
  type TargetNotes,
  newTargetNotes,
  noteLanded,
  isParamSent,
  noteTarget,
  refuseIfNoneLanded,
  reportTargetNotes,
} from "#src/tools/shared/helpers/target-notes.ts";
import {
  SEND_PARAMS,
  type SendResult,
  withSupersededSends,
} from "#src/tools/shared/sends/send-list.ts";
import { type TrackToDrumRackResult } from "#src/tools/shared/remote-script/device-conversions/device-conversions-contract.ts";
import { getColorForIndex } from "#src/tools/shared/validation/color-parsing.ts";
import { getNameForIndex } from "#src/tools/shared/validation/name-parsing.ts";
import { pathField } from "#src/tools/shared/validation/object-path-for-api.ts";
import {
  type AppliedTarget,
  type MaybePromise,
  type Step,
} from "#src/tools/shared/write-pipeline/write-pipeline-types.ts";
import {
  type PanningMode,
  type TrackMixerApplied,
  applyMixerProperties,
} from "../track-mixer-updates.ts";
import { replacedTrack } from "../convert/dependent-routings.ts";
import { removedSourceDetail } from "../convert/removed-source-detail.ts";
import { noteAnalyzerBeforeMixer } from "../analyzer-before-mixer.ts";
import { applyMonitoringState } from "../track-monitoring-updates.ts";
import {
  type RoutingParams,
  applyRoutingProperties,
} from "../track-routing-updates.ts";
import { applyTrackSends, type TrackSends } from "../track-send-updates.ts";
import { applyTrackSwitches } from "../track-switch-updates.ts";
import {
  type UpdateTakeLaneResult,
  updateTakeLane,
} from "../track-take-lanes.ts";
import {
  type TrackConverted,
  trackToDrumRack,
} from "../convert/track-to-drum-rack.ts";
import { type TrackChecked } from "./check-track-call.ts";
import { type UpdateTrackArgs } from "./parse-track-call.ts";
import { type TrackPayload } from "./resolve-track-targets.ts";

export interface UpdateTrackResult extends TrackMixerApplied {
  id: string;
  path?: string;
  /**
   * The name the track ended up with, when it isn't the one asked for. `detail`
   * says why, and there is no `ok` — the rename happened.
   */
  name?: string;
  /** The palette color Live settled on, when it isn't the one asked for */
  color?: string;
  detail?: string;
  /** Every send the call wrote, read back off the track */
  sends?: SendResult[];
  /** The new track `convert` made */
  converted?: TrackConverted;
}

/** One target's entry: a track's, or a take lane's. */
export type TrackEntry = UpdateTrackResult | UpdateTakeLaneResult;

/** Params that name a track rather than asking anything of it, plus the
 * deprecated routing aliases the current names already stand in for. */
const NOT_TRACK_WORK = new Set([
  "id",
  "ids",
  "path",
  "paths",
  "inputRoutingTypeId",
  "inputRoutingChannelId",
  "outputRoutingTypeId",
  "outputRoutingChannelId",
]);

/** The mixer values one track takes from the call. */
interface MixerParams {
  gainDb?: number;
  pan?: number;
  panningMode?: PanningMode;
  leftPan?: number;
  rightPan?: number;
}

/**
 * Write one target: a take lane's name, or a track's properties. Each piece is
 * reported as it lands, so a throw later in the write keeps the target's entry
 * and says what already changed.
 * @param target - The target
 * @param step - The call's state for this target
 * @returns The target's entry
 */
export function writeTrack(
  target: AppliedTarget<TrackPayload>,
  step: Step<TrackChecked>,
): MaybePromise<TrackEntry> {
  const { data } = target;

  if (data.kind === "lane") {
    const { args, parsedNames, laneIgnores } = step.checked;
    const name = getNameForIndex(args.name, step.index, parsedNames);

    return updateTakeLane(data.spec, name, laneIgnores, step.landed);
  }

  return writeTrackProperties(data.track, step);
}

// --- Helpers below main export ---

/** What the call asked of one track, as this target's place in it reads. */
interface TrackAsk {
  name: string | undefined;
  color: string | undefined;
  routing: RoutingParams;
}

/**
 * Write every property the call asked of one track.
 * @param track - The track
 * @param step - The call's state for this target
 * @returns The track's entry
 * @throws Error when the call asked only for writes the track can't take
 */
function writeTrackProperties(
  track: LiveAPI,
  step: Step<TrackChecked>,
): MaybePromise<UpdateTrackResult> {
  const { checked, index } = step;
  const { args } = checked;
  const address = { id: track.id, ...pathField(track) };
  const landed = (phrase: string): void => step.landed(phrase, address);
  const ask: TrackAsk = {
    name: getNameForIndex(args.name, index, checked.parsedNames),
    color: getColorForIndex(args.color, index, checked.parsedColors),
    routing: checked.routingAt(index),
  };
  const asked = trackWorkAsked(args, ask);
  const notes = newTargetNotes(landed);
  const fields = writeTrackValues(track, step, ask, notes);

  if (args.convert == null) {
    noteAnalyzerBeforeMixer(track, args, notes);

    return reportTargetNotes({ ...address, ...fields }, notes, asked);
  }

  // Last: it adds a track, and Live may delete this one.
  const conversionNotes = newTargetNotes(landed);

  return trackToDrumRack(track, conversionNotes, checked.conversion).then(
    (conversion) => {
      const { converted, removed } = conversion ?? {};

      if (converted != null && removed != null) {
        return reportRemovedSource(address.id, converted, removed, {
          step,
          ask,
          asked,
          notes: conversionNotes,
        });
      }

      // The values stayed on this track. Said now, so an analyzer is named where
      // it sits after the conversion. The conversion already landed: a failure
      // here only loses the note.
      try {
        noteAnalyzerBeforeMixer(track, args, notes);
      } catch {
        // Nothing to say about a track that has changed under us.
      }

      return reportTargetNotes(
        { ...address, ...fields, ...(converted == null ? {} : { converted }) },
        joinNotes(notes, conversionNotes),
        asked,
      );
    },
  );
}

/**
 * The entry for a conversion after which Live deleted the source, and with it
 * what the call wrote there: write the values again, on the new track, over
 * the settings the remote script carried to it.
 * @param id - The source track's id
 * @param converted - What the conversion made
 * @param removed - What the remote script answered about the source
 * @param again - What the second write needs
 * @param again.step - The call's state for this target
 * @param again.ask - What the call asked of this target
 * @param again.asked - The work asked, for the notes
 * @param again.notes - What the conversion had to say
 * @returns The entry, which describes the new track
 */
async function reportRemovedSource(
  id: string,
  converted: TrackConverted,
  removed: TrackToDrumRackResult,
  again: {
    step: Step<TrackChecked>;
    ask: TrackAsk;
    asked: Record<string, unknown>;
    notes: TargetNotes;
  },
): Promise<UpdateTrackResult> {
  const { step, ask, asked, notes } = again;
  const madeId = converted.track.id;

  step.checked.replaced.push(
    replacedTrack(
      { index: step.index, source: id, made: madeId },
      removed.dependent_routings,
    ),
  );

  const made = LiveAPI.from(madeId);
  const landed: string[] = [];
  const movedNotes = newTargetNotes((phrase) => {
    landed.push(phrase);
    step.landed(phrase, { id });
  });
  let fields: Omit<UpdateTrackResult, "id" | "path"> = {};
  let own = asked;

  // Before any wait, so these join the conversion's undo step. The conversion
  // already landed: a value the new track won't take is a detail, not a failed
  // target.
  try {
    fields = writeTrackValues(made, step, ask, movedNotes);
  } catch (error) {
    const failed = firstUnwritten(asked, landed.concat(movedNotes.refused));
    const done =
      landed.length === 0 ? "" : `; already changed: ${landed.join(", ")}`;

    // The write stopped there, so the values after it weren't written.
    own = pickParams(asked, (param) => landed.includes(param));
    noteTarget(
      movedNotes,
      `the new track didn't take ${failed ?? "all of the values"}: ${errorMessage(error)}${done}`,
    );
  }

  own = pickParams(own, (param) => !movedNotes.refused.includes(param));
  notes.said.push(await removedSourceDetail(made, removed, own));

  // The source's path names another track now.
  return reportTargetNotes(
    { id, ...fields, converted },
    joinNotes(movedNotes, notes),
    asked,
  );
}

/**
 * Some of the params a call sent.
 * @param asked - What the call asked of the track
 * @param keep - Whether to keep a param, by name
 * @returns The ones kept, with their values
 */
function pickParams(
  asked: Record<string, unknown>,
  keep: (param: string) => boolean,
): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(asked).filter(([param]) => keep(param)),
  );
}

/** The params a track write takes, in the order it writes them. */
const WRITE_ORDER = [
  "name",
  "color",
  "mute",
  "solo",
  "arm",
  "gainDb",
  "panningMode",
  "pan",
  "leftPan",
  "rightPan",
  "inputRoutingType",
  "inputRoutingChannel",
  "outputRoutingType",
  "outputRoutingChannel",
  "monitoringState",
  "sends",
];

/**
 * The first param a write that threw hadn't got to yet, which is the one it
 * threw on: the params are written in {@link WRITE_ORDER}.
 * @param asked - What the call asked of the track
 * @param settled - What landed or was refused before the throw
 * @returns The param, or undefined when the write asked for none of them
 */
function firstUnwritten(asked: object, settled: string[]): string | undefined {
  const sent = asked as Record<string, unknown>;

  return WRITE_ORDER.find(
    (param) => isParamSent(sent[param]) && !settled.includes(param),
  );
}

/**
 * Write the values the call asked of one track, but not its conversion.
 * @param track - The track
 * @param step - The call's state for this target
 * @param ask - What the call asked of this target
 * @param notes - What the track's entry has to say, added to
 * @returns What the writes landed, read back off the track
 */
function writeTrackValues(
  track: LiveAPI,
  step: Step<TrackChecked>,
  ask: TrackAsk,
  notes: TargetNotes,
): Omit<UpdateTrackResult, "id" | "path"> {
  const { checked, index } = step;
  const { args } = checked;
  const { name, color, routing } = ask;
  const rename = returnTrackRename(track.path, name);

  track.setAll({ name: rename.write, color }, (property) =>
    noteLanded(notes, property),
  );
  applyTrackSwitches(
    track,
    { mute: args.mute, solo: args.solo, arm: args.arm },
    notes,
  );

  const colorLanded = color == null ? {} : landedColor(track, color);
  const mixer = trackMixer(track, args, notes);

  applyRoutingProperties(track, routing, notes, checked.routingNames);
  applyMonitoringState(track, args.monitoringState, notes);

  const sends = writeSends(track, checked.sendsAt(index), notes);

  // Optimistic except for the color, mixer and sends, read back off the
  // track. Each of those can have its own say, so the details are joined
  // rather than spread over one another.
  const detail = joinDetails([
    rename.landed.detail,
    colorLanded.detail,
    mixer.detail,
  ]);

  return {
    ...rename.landed,
    ...colorLanded,
    ...mixer,
    ...(detail == null ? {} : { detail }),
    ...(sends.length > 0 ? { sends } : {}),
  };
}

/**
 * Two parts of one target's turn, said as one.
 * @param first - What the first part had to say
 * @param then - What the part after it had to say
 * @returns Both, first part first
 */
function joinNotes(first: TargetNotes, then: TargetNotes): TargetNotes {
  return {
    said: [...first.said, ...then.said],
    refused: [...first.refused, ...then.refused],
    unlanded: [...first.unlanded, ...then.unlanded],
    ...(first.altered === true || then.altered === true
      ? { altered: true as const }
      : {}),
  };
}

/**
 * Write a track's mixer, when the call asked for any of it.
 * @param track - Track object
 * @param args - The call's args; only its mixer values are read
 * @param notes - What the track's entry has to say, added to
 * @returns What the write landed, read back; empty when none was asked for
 */
function trackMixer(
  track: LiveAPI,
  args: MixerParams,
  notes: TargetNotes,
): TrackMixerApplied {
  const { gainDb, pan, panningMode, leftPan, rightPan } = args;
  const params: MixerParams = { gainDb, pan, panningMode, leftPan, rightPan };

  return Object.values(params).some((value) => value != null)
    ? applyMixerProperties(track, params, notes)
    : {};
}

/**
 * Write a track's sends, and say which ones the entry has something to report
 * about.
 * @param track - Track object
 * @param resolved - The sends this track takes, matched to return tracks
 * @param notes - What the track's entry has to say, added to
 * @returns The sends to report: one that took the level asked for has nothing
 *   to say, so only the rest report, then the ones that named no return track
 */
function writeSends(
  track: LiveAPI,
  resolved: TrackSends,
  notes: TargetNotes,
): SendResult[] {
  const landed = applyTrackSends(track, resolved.winners, (phrase) =>
    noteLanded(notes, phrase),
  );
  const entries = withSupersededSends(landed, resolved.collisions);

  refuseIfNoneLanded(
    notes,
    SEND_PARAMS,
    "send",
    [...landed.values(), ...resolved.unresolved],
    (send) => send.return,
  );

  return [
    ...entries.filter((send) => send.detail != null),
    ...resolved.unresolved,
  ];
}

/**
 * What the call asked of one track. The addressing params and the deprecated
 * routing aliases are left out: only work decides whether a refusal leaves the
 * track with nothing, and an alias would count its own refused param twice.
 * @param args - The call's parameters
 * @param ask - The name, color and routing this target takes from the lists
 * @returns The work asked, keyed by param name
 */
function trackWorkAsked(
  args: UpdateTrackArgs,
  ask: TrackAsk,
): Record<string, unknown> {
  const work = Object.entries(args).filter(([key]) => !NOT_TRACK_WORK.has(key));

  return {
    ...Object.fromEntries(work),
    name: ask.name,
    color: ask.color,
    ...ask.routing,
  };
}
