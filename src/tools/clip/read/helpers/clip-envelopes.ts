// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

// Clip automation envelopes, which the Live API can't reach at all: only the
// Producer Pal remote script can, over a round trip per envelope.

import { formatEnvelopeNotation } from "#src/notation/barbeat/envelope/envelope-notation.ts";
import {
  ARRANGEMENT_CLIP_NOTE,
  envelopeRoute,
} from "#src/tools/clip/envelopes/envelope-route.ts";
import {
  type EnvelopeTrack,
  envelopeSlotOf,
  trackObject,
  trackText,
} from "#src/tools/clip/envelopes/envelope-track.ts";
import {
  ENVELOPE_ROUTES,
  type EnvelopeListResult,
  type EnvelopeReadResult,
} from "#src/tools/clip/envelopes/remote-script-envelope-contract.ts";
import {
  parseSlotName,
  readSlotMap,
  slotName,
  type SlotMap,
} from "#src/tools/shared/device/helpers/params/hosted-automation-slots.ts";
import {
  detectHostedPlugin,
  hostedParamId,
} from "#src/tools/shared/device/helpers/params/hosted-plugin-reading.ts";

/** How many events of one envelope a read returns before it says `truncated`. */
const MAX_ENVELOPE_EVENTS = 32;

/** A device segment of the remote script's device path: d0, or c1 for a chain. */
const DEVICE_SEGMENT = /^(d|c|rc)(\d+)$/;
/** Where a segment's letters lead. */
const SEGMENT_CHILDREN: Record<string, string> = {
  d: "devices",
  c: "chains",
  rc: "return_chains",
};

/** A mixer send, as the remote script names it: send0, send1, ... */
const SEND_PARAMETER = /^send(\d+)$/;

/** What a clip's envelopes say when it holds ones Producer Pal can't see. */
const UNREADABLE_ENVELOPES =
  "the clip has envelopes Producer Pal can't read (modulation, clip-level ones like Gain, or MIDI CC)";

/** The note on every envelope of an unwarped audio clip. */
const UNWARPED_ENVELOPE_NOTE =
  "doesn't play: the clip is unwarped. Turn warping on to hear it";

/** One automated parameter on a clip. */
export interface ClipEnvelope {
  /** The parameter's name, as Live shows it */
  parameter: string;
  /** The Live parameter object's id */
  id?: string;
  /** The device the parameter belongs to, "t3/d0"; absent for a mixer param and a hosted plug-in's param, whose `id` has it */
  device?: string;
  /** The wrapper's automation slot, when this is a hosted plug-in's param: its `parameter` and `id` are the plug-in's */
  slot?: string;
  eventCount: number;
  /** Set when the clip holds more events than the read returned */
  truncated?: true;
  /** The automation as envelope notation, in the clip's own meter; absent when it couldn't be read */
  events?: string;
  /** Why `events` is absent, or why the envelope doesn't play */
  detail?: string;
}

/** One envelope, as the list route reports it. */
export type ListedEnvelope = EnvelopeListResult["envelopes"][number];

/**
 * Read every automated parameter on a clip through the remote script.
 * @param clip - LiveAPI clip object
 * @param isArrangementClip - Whether the clip is in the arrangement
 * @param clipMeter - Getter for the clip's meter, which spells the event times
 * @param deadline - The request deadline from ToolContext, if any
 * @param manage - Whether the caller can use ppal-manage
 * @returns One entry per automated parameter, each saying why when its events
 *   couldn't be read or can't play, or why there are none to report at all
 */
export async function clipEnvelopes(
  clip: LiveAPI,
  isArrangementClip: boolean,
  clipMeter: () => { numerator: number; denominator: number },
  deadline: number | null | undefined,
  manage: boolean,
): Promise<ClipEnvelope[] | string> {
  if (isArrangementClip) {
    return ARRANGEMENT_CLIP_NOTE;
  }

  const placed = envelopeSlotOf(clip);

  if (placed == null) {
    return "only a clip in a session clip slot can report its automation";
  }

  const { track, slot } = placed;
  const target = { track: trackText(track), slot };
  const listed = await envelopeRoute<EnvelopeListResult>(
    ENVELOPE_ROUTES.list,
    target,
    deadline,
    manage,
  );

  if (!listed.ok) {
    return listed.reason;
  }

  // `has_envelopes` is true for any envelope; the routes only see automation.
  if (
    listed.result.envelopes.length === 0 &&
    (clip.getProperty("has_envelopes") as number) > 0
  ) {
    return UNREADABLE_ENVELOPES;
  }

  const unwarped =
    (clip.getProperty("is_audio_clip") as number) > 0 &&
    (clip.getProperty("warping") as number) === 0;
  const envelopes: ClipEnvelope[] = [];
  const wrappers = new Map<string, SlotMap | null>();

  let stalledReason: string | undefined;

  for (const entry of listed.result.envelopes) {
    const identity = envelopeIdentity(track, entry, wrappers);

    if (stalledReason != null) {
      envelopes.push(
        unreadEnvelope(identity, entry, `not read: ${stalledReason}`),
      );

      continue;
    }

    const read = await envelopeRoute<EnvelopeReadResult>(
      ENVELOPE_ROUTES.read,
      {
        ...target,
        ...parameterTarget(entry),
        limit: MAX_ENVELOPE_EVENTS,
      },
      deadline,
      manage,
    );

    if (!read.ok) {
      // With nothing read yet, the reason is the answer.
      if (!read.available && envelopes.length === 0) {
        return read.reason;
      }

      // A stalled or missing route would fail the rest the same way.
      if (!read.available || read.stalled != null) {
        stalledReason = read.reason;
      }

      envelopes.push(unreadEnvelope(identity, entry, read.reason));

      continue;
    }

    envelopes.push(
      envelopeEntry(identity, entry, read.result, clipMeter, unwarped),
    );
  }

  return envelopes;
}

// --- Helpers below main exports ---

/**
 * Name one listed envelope's parameter the way a read route takes it.
 * @param entry - One envelope from the list route
 * @returns The device and parameter args for the read
 */
export function parameterTarget(entry: ListedEnvelope): {
  device?: string;
  parameter?: string | number;
} {
  // A mixer parameter goes by name: the track's, or a chain's with `device`.
  return {
    ...(entry.device != null && { device: entry.device }),
    parameter: entry.parameter_name ?? entry.parameter_index,
  };
}

/**
 * Name one listed envelope's parameter on a result entry. A hosted plug-in's
 * param is named as the plug-in has it, with the slot that carries it.
 * @param track - The clip's track, which spells the device path
 * @param entry - What the list route said about the parameter
 * @param wrappers - What this read has learned about each device's slots
 * @returns The parameter, id, device and slot the entry names it by
 */
export function envelopeIdentity(
  track: EnvelopeTrack,
  entry: ListedEnvelope,
  wrappers: Map<string, SlotMap | null>,
): Pick<ClipEnvelope, "parameter" | "id" | "device" | "slot"> {
  const hosted = hostedIdentity(track, entry, wrappers);

  if (hosted != null) {
    return hosted;
  }

  const id = parameterId(track, entry);

  return {
    parameter: entry.parameter.name,
    ...(id != null && { id }),
    ...(entry.device != null && {
      device: `${trackText(track)}/${entry.device}`,
    }),
  };
}

/**
 * Name a listed envelope in a note: `pan` for one of the track's own mixer
 * parameters, else the parameter with its device or chain, `Frequency (t0/d1)`.
 * @param track - The clip's track, which spells the device path
 * @param entry - What the list route said about the parameter
 * @param wrappers - What this read has learned about each device's slots
 * @returns The name
 */
export function envelopeName(
  track: EnvelopeTrack,
  entry: ListedEnvelope,
  wrappers: Map<string, SlotMap | null>,
): string {
  if (entry.device == null) {
    return entry.parameter_name ?? entry.parameter.name;
  }

  const { parameter } = envelopeIdentity(track, entry, wrappers);

  return `${parameter} (${trackText(track)}/${entry.device})`;
}

/**
 * Name an envelope on a wrapper's automation slot by the plug-in param the slot
 * drives, when it drives one.
 * @param track - The clip's track, which spells the device path
 * @param entry - What the list route said about the parameter
 * @param wrappers - What this read has learned about each device's slots
 * @returns The plug-in param's name, an id that targets it, and the slot; null
 *   for any other parameter, and for a slot that drives nothing
 */
function hostedIdentity(
  track: EnvelopeTrack,
  entry: ListedEnvelope,
  wrappers: Map<string, SlotMap | null>,
): Pick<ClipEnvelope, "parameter" | "id" | "slot"> | null {
  const slot = parseSlotName(entry.parameter.name.trim());

  if (slot == null || entry.device == null) {
    return null;
  }

  if (!wrappers.has(entry.device)) {
    wrappers.set(entry.device, slotsOf(track, entry.device));
  }

  const driven = wrappers.get(entry.device)?.mapped.get(slot);

  // The id spells the device path, so the entry leaves `device` out.

  return driven == null
    ? null
    : {
        parameter: driven.name,
        id: `${trackText(track)}/${entry.device}/${hostedParamId(driven.index)}`,
        slot: slotName(slot),
      };
}

/**
 * @param track - The clip's track
 * @param device - The remote script's device path
 * @returns What the device's slots drive, or null when it isn't a hosted
 *   plug-in or can't say
 */
function slotsOf(track: EnvelopeTrack, device: string): SlotMap | null {
  const wrapper = envelopeDevice(trackObject(track), device);

  if (wrapper == null || detectHostedPlugin(wrapper) == null) {
    return null;
  }

  const read = readSlotMap(wrapper.id);

  return read.ok ? read.slots : null;
}

/**
 * Build the entry for a parameter whose events weren't read.
 * @param identity - How the entry names the parameter
 * @param entry - What the list route said about the parameter
 * @param detail - Why its events are missing
 * @returns The entry, with the event count the list gave
 */
function unreadEnvelope(
  identity: Pick<ClipEnvelope, "parameter" | "id" | "device" | "slot">,
  entry: ListedEnvelope,
  detail: string,
): ClipEnvelope {
  return {
    ...identity,
    eventCount: entry.event_count,
    detail,
  };
}

/**
 * Build one envelope's result entry.
 * @param identity - How the entry names the parameter
 * @param entry - What the list route said about the parameter
 * @param read - What the read route returned for it
 * @param clipMeter - Getter for the clip's meter
 * @param unwarped - Whether the clip is audio with warping off
 * @returns The entry for the clip result
 */
function envelopeEntry(
  identity: Pick<ClipEnvelope, "parameter" | "id" | "device" | "slot">,
  entry: ListedEnvelope,
  read: EnvelopeReadResult,
  clipMeter: () => { numerator: number; denominator: number },
  unwarped: boolean,
): ClipEnvelope {
  const { numerator, denominator } = clipMeter();
  // A slot shows its own 0-1 number, not what the plug-in shows there, and a
  // display in parentheses is what a write reads in the plug-in's units.
  const hosted = identity.slot != null;

  return {
    ...identity,
    eventCount: read.event_count ?? entry.event_count,
    ...(read.truncated === true && { truncated: true as const }),
    events: formatEnvelopeNotation(
      (read.events ?? []).map((event) => ({
        time: event.time,
        value: event.value,
        display: hosted ? undefined : event.display_str,
        coefficients: event.coefficients,
      })),
      { timeSigNumerator: numerator, timeSigDenominator: denominator },
    ),
    ...(unwarped && { detail: UNWARPED_ENVELOPE_NOTE }),
  };
}

/**
 * The id of the Live parameter an envelope automates, so a caller can address
 * it the way every other tool result does.
 * @param track - The clip's track
 * @param entry - One envelope from the list route
 * @returns The parameter's id, or null when nothing is at that address
 */
function parameterId(
  track: EnvelopeTrack,
  entry: ListedEnvelope,
): string | null {
  const parameter = envelopeParameter(
    trackObject(track),
    entry.device,
    entry.parameter_name ?? entry.parameter_index ?? 0,
  );

  return parameter != null && parameter.exists() ? parameter.id : null;
}

/**
 * The Live parameter at the address the remote script uses for an envelope.
 * @param track - The clip's track
 * @param device - The remote script's device or chain path, if any
 * @param parameter - The parameter's index on its device, or volume/pan/send0..
 * @returns The parameter, or null when the address isn't one we can walk
 */
export function envelopeParameter(
  track: LiveAPI,
  device: string | undefined,
  parameter: string | number,
): LiveAPI | null {
  // A name is a mixer parameter: the track's, or the chain's `device` ends on.
  const holder = device == null ? track : envelopeDevice(track, device);

  if (holder == null) {
    return null;
  }

  return typeof parameter === "number"
    ? holder.child("parameters", String(parameter))
    : mixerParameter(holder, parameter);
}

/**
 * Walk d0, d0/c1/d0, d0/rc0/d0 to a device, or d0/c1 to a chain.
 * @param track - The clip's track
 * @param device - The remote script's device path
 * @returns The device or chain, or null when the path isn't one we can walk
 */
export function envelopeDevice(track: LiveAPI, device: string): LiveAPI | null {
  let container = track;

  for (const segment of device.split("/")) {
    const match = DEVICE_SEGMENT.exec(segment);

    if (match == null) {
      return null;
    }

    container = container.child(
      SEGMENT_CHILDREN[match[1] as string] as string,
      match[2] as string,
    );
  }

  return container;
}

/**
 * A mixer's volume, pan or send, as the remote script names it.
 * @param track - The clip's track, or a rack chain
 * @param name - volume, pan, or send0..
 * @returns The parameter, or null when the name isn't one of those
 */
export function mixerParameter(track: LiveAPI, name?: string): LiveAPI | null {
  const mixer = track.child("mixer_device");

  if (name === "volume") {
    return mixer.child("volume");
  }

  if (name === "pan") {
    return mixer.child("panning");
  }

  const send = SEND_PARAMETER.exec(name ?? "");

  return send == null ? null : mixer.child("sends", send[1] as string);
}
