// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

/**
 * Reading a clip's envelopes back, and turning the model's tool calls into
 * facts about what landed, for the automation scenarios.
 *
 * All of them use the Lead clip of basic-with-drum-and-lead-clips: 2 bars of
 * 4/4 on t3, scene 1.
 */

import {
  getAllToolCalls,
  parsedToolResult,
  toolCallFailed,
} from "../../../../assertions/index.ts";
import {
  type EvalAssertion,
  type EvalTurnResult,
  type ToolCall,
} from "../../../../types.ts";
import { TOOLS } from "#evals/shared/tool-names.ts";

export const TOOL_READ_CLIP = TOOLS.readClip;
export const TOOL_UPDATE_CLIP = TOOLS.updateClip;
export const TOOL_DUPLICATE = TOOLS.duplicate;
export const TOOL_CREATE_CLIP = TOOLS.createClip;

/** The Lead clip: session slot, and its track's index. */
export const LEAD_CLIP = "t3/s0";
export const LEAD_TRACK_INDEX = 3;

/** Judge-criteria note on raw volume values: the judge can't know Live's scale. */
export const VOLUME_SCALE_NOTE = `Envelope values are raw: mixer volume 0.85 is 0 dB (unity) and 1 is the
fader's top (+6 dB).`;

/**
 * For prompts that ask for "full" volume. The volume checks accept either top
 * value, so a reply calling either one "full" must not fail. Keep it out of
 * prompts that don't say "full": there it made Jev pass a wrong end level.
 */
export const FULL_VOLUME_NOTE = `${VOLUME_SCALE_NOTE} Either counts as "full" volume.`;

/** One automated parameter, as ppal-read-clip's `envelopes` reports it. */
export interface ClipEnvelopeRead {
  /** Live's own name for the parameter. */
  parameter: string;
  /** Set for a device parameter, e.g. "t3/d3"; absent for a mixer one. */
  device?: string;
  eventCount: number;
  /** Notation like "1|1 0.4 (display) / 2|1 0.85 (display)". */
  events?: string;
}

/**
 * The Lead clip's envelopes, read back after the turns. `check` names what is
 * wrong, or returns null when all is well.
 *
 * @param check - Judges the envelopes the clip reports
 * @returns A state assertion over the Lead clip's automation
 */
export function assertLeadEnvelopes(
  check: (envelopes: ClipEnvelopeRead[]) => string | null,
): EvalAssertion {
  return {
    type: "state",
    tool: TOOL_READ_CLIP,
    args: { path: LEAD_CLIP, include: ["envelopes"] },
    expect: (result) => check(envelopesOf(result)) == null,
    explain: (result) => check(envelopesOf(result)) ?? "",
  };
}

/**
 * The envelopes of a read-clip result. A read that couldn't reach them (no
 * remote script) reports prose instead, which counts as none.
 *
 * @param result - Parsed ppal-read-clip result
 * @returns The envelope entries, or an empty list
 */
export function envelopesOf(result: unknown): ClipEnvelopeRead[] {
  const envelopes = (result as { envelopes?: unknown } | null)?.envelopes;

  return Array.isArray(envelopes) ? (envelopes as ClipEnvelopeRead[]) : [];
}

/** A connector between two points: `/` (ramp), `_` (jump) or `~N` (curve). */
const CONNECTOR = /\s+(?:\/|_|~[-+]?[\d.]+)\s+/;

/** The `~N` amounts of an envelope's curved ramps. */
const CURVE_AMOUNT = /\s~([-+]?\d*\.?\d+)(?=\s)/g;

/**
 * Drop the "(display)" Live adds after a point, which may hold numbers too.
 *
 * @param events - An envelope's `events` notation
 * @returns The notation without displays
 */
function withoutDisplays(events: string | undefined): string {
  return (events ?? "").replaceAll(/\([^()]*\)/g, "");
}

/**
 * The raw point values of an envelope's notation, in time order.
 *
 * @param events - An envelope's `events` notation
 * @returns One value per point
 */
export function envelopeValues(events: string | undefined): number[] {
  return withoutDisplays(events)
    .split(CONNECTOR)
    .map((point) => Number(point.trim().split(/\s+/)[1]))
    .filter((value) => !Number.isNaN(value));
}

/**
 * The time of each point of an envelope's notation, as written ("1|1", "2|2.5").
 *
 * @param events - An envelope's `events` notation
 * @returns One time per point, in order
 */
export function envelopeTimes(events: string | undefined): string[] {
  return withoutDisplays(events)
    .split(CONNECTOR)
    .map((point) => point.trim().split(/\s+/)[0] ?? "")
    .filter((time) => time !== "");
}

/**
 * The amounts of an envelope's curved ramps (`~N`), in time order. A straight
 * ramp (`/`) and a jump (`_`) have none.
 *
 * @param events - An envelope's `events` notation
 * @returns One amount per curved ramp, -1 to 1
 */
export function curveAmounts(events: string | undefined): number[] {
  return [...` ${withoutDisplays(events)} `.matchAll(CURVE_AMOUNT)].map(
    (match) => Number(match[1]),
  );
}

/**
 * Whether an envelope's value is lower at its end than at its start.
 *
 * @param envelope - The envelope to check
 * @returns True when the first point is below the last
 */
export function risesOverTime(envelope: ClipEnvelopeRead): boolean {
  const values = envelopeValues(envelope.events);

  const first = values[0];
  const last = values.at(-1);

  return values.length >= 2 && first != null && last != null && first < last;
}

/** How much of a rise ramps must carry for it to count as a fade, not a jump. */
export const MIN_RAMP_SHARE = 0.5;

/** A connector with its token kept, to tell a ramp (`/`, `~N`) from a jump. */
const CONNECTOR_TOKEN = /\s+(\/|_|~[-+]?[\d.]+)\s+/;

/**
 * How much of an envelope's net rise comes from ramps (`/` or `~N`) rather than
 * jumps (`_`), as a share from 0 to 1. A fade is all ramp; a hold-then-jump is
 * none. 0 when the envelope doesn't end higher than it starts.
 *
 * @param envelope - The envelope to check
 * @returns The share of the first-to-last rise that ramps carry
 */
export function rampShareOfRise(envelope: ClipEnvelopeRead): number {
  // split with a capture group gives point, connector, point, connector, ...
  const parts = withoutDisplays(envelope.events).split(CONNECTOR_TOKEN);
  const first = pointValue(parts[0]);
  const last = pointValue(parts.at(-1));
  let ramped = 0;

  for (let i = 1; i < parts.length; i += 2) {
    const rise = pointValue(parts[i + 1]) - pointValue(parts[i - 1]);

    if (parts[i] !== "_" && rise > 0) {
      ramped += rise;
    }
  }

  return last > first ? Math.min(1, ramped / (last - first)) : 0;
}

/**
 * The value of one "bar|beat value" point, NaN when it has none.
 *
 * @param point - One point's notation
 * @returns The point's value
 */
function pointValue(point: string | undefined): number {
  return Number((point ?? "").trim().split(/\s+/)[1]);
}

/**
 * Split the clip's envelopes into volume, pan and the rest of the mixer (the
 * sends), and the device parameters. Live's names for the mixer parameters
 * aren't ours to predict, so a send is any mixer envelope that isn't volume or
 * pan.
 *
 * @param envelopes - The envelopes a clip reports
 * @returns The envelopes by kind
 */
export function sortEnvelopes(envelopes: ClipEnvelopeRead[]): {
  volume: ClipEnvelopeRead[];
  pan: ClipEnvelopeRead[];
  sends: ClipEnvelopeRead[];
  devices: ClipEnvelopeRead[];
} {
  const mixer = envelopes.filter((envelope) => envelope.device == null);
  const volume = mixer.filter((envelope) => /vol/i.test(envelope.parameter));
  const pan = mixer.filter((envelope) => /pan/i.test(envelope.parameter));

  return {
    volume,
    pan,
    sends: mixer.filter(
      (envelope) => !volume.includes(envelope) && !pan.includes(envelope),
    ),
    devices: envelopes.filter((envelope) => envelope.device != null),
  };
}

/**
 * The clip's one device envelope, which must be `parameter` on a device on the
 * Lead track. Else what is wrong.
 *
 * @param envelopes - The envelopes a clip reports
 * @param parameter - The parameter the envelope must automate
 * @param name - The parameter's name, for the failure message
 * @returns The envelope, or what's wrong
 */
export function onlyLeadDeviceEnvelope(
  envelopes: ClipEnvelopeRead[],
  parameter: RegExp,
  name: string,
): ClipEnvelopeRead | string {
  const [only] = sortEnvelopes(envelopes).devices;

  if (envelopes.length !== 1 || only == null) {
    return `expected one device envelope, got ${parameterNames(envelopes)}`;
  }

  // A device anywhere on the Lead track, in a rack chain or not.
  if (
    !parameter.test(only.parameter) ||
    !(only.device ?? "").startsWith("t3/")
  ) {
    return `expected ${name} on a Lead device, got ${only.parameter} on ${only.device ?? "?"}`;
  }

  return only;
}

/**
 * Every ppal-update-clip call whose `envelopes` landed on at least one line,
 * in call order, on session or arrangement clips. Failed attempts don't
 * count.
 *
 * @param turns - All conversation turns
 * @returns The calls that wrote automation
 */
export function envelopeWrites(turns: EvalTurnResult[]): ToolCall[] {
  return getAllToolCalls(turns).filter(
    (call) =>
      call.name === TOOL_UPDATE_CLIP &&
      typeof call.args.envelopes === "string" &&
      resultEntries(call).some(
        (entry) => typeof entry.envelopes === "number" && entry.envelopes > 0,
      ),
  );
}

/**
 * Passes when at least one envelopes write landed.
 * @returns A custom assertion over every turn
 */
export function assertEnvelopeWriteLanded(): EvalAssertion {
  return {
    type: "custom",
    description: "an envelopes write landed",
    assert: (turns) => envelopeWrites(turns).length > 0,
  };
}

/**
 * The parameters a clip automates, for a failure message.
 * @param envelopes - The envelopes a clip reports
 * @returns Their names, comma-separated, or "none"
 */
export function parameterNames(envelopes: ClipEnvelopeRead[]): string {
  return envelopes.map((envelope) => envelope.parameter).join(", ") || "none";
}

/**
 * Whether a call put a clip on the arrangement: a duplicate or create with a
 * `[position]` destination.
 *
 * @param call - A tool call
 * @returns True for a successful call that names an arrangement spot
 */
export function placesOnArrangement(call: ToolCall): boolean {
  const destination =
    call.name === TOOL_DUPLICATE
      ? call.args.toPath
      : call.name === TOOL_CREATE_CLIP
        ? call.args.path
        : undefined;

  return (
    typeof destination === "string" &&
    destination.includes("[") &&
    !toolCallFailed(call)
  );
}

/**
 * The entries of a write call's result, one or many.
 *
 * @param call - A tool call
 * @returns The result entries, empty when it has none
 */
export function resultEntries(call: ToolCall): Array<Record<string, unknown>> {
  const result = parsedToolResult(call) as unknown;

  if (Array.isArray(result)) {
    return result as Array<Record<string, unknown>>;
  }

  return result == null ? [] : [result as Record<string, unknown>];
}
