// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

// Synthetic Sets for the read-als automation tests.

import { writeFileSync } from "node:fs";
import path from "node:path";
import { gzipSync } from "node:zlib";
import { readAls } from "../../../examples/skills/ableton-read-als/read-als.mjs";

const PAST = -63072000;

export const SILENCE = 0.0003162277571;

// Live's encoding: (numerator - 1) + 99 * log2(denominator)
const FOUR_FOUR = 201;

export const THREE_FOUR = 200;
export const SIX_EIGHT = 302;

export type Event = [
  time: number,
  value: number | boolean,
  curve?: [number, number, number, number],
];

export interface Lane {
  device?: string;
  parameter: string;
  to?: string;
  unit?: string;
  range?: [number, number];
  values?: string[];
  stepped?: boolean;
  before: Point;
  points: Point[];
  omitted?: { count: number; from: string; min?: number; max?: number };
  next?: Point;
}

export interface Point {
  at?: string;
  value: number | string | boolean;
  curve?: number[];
}

export interface Result {
  automationNote: string;
  tracks: { name: string; group?: string; automation: Lane[] }[];
  mainTrack: { automation: Lane[] };
}

let dir: string;
let fileCount = 0;

/**
 * Where writeSet puts its files. The test file makes and removes it.
 * @param folder - An existing folder
 */
export function useFolder(folder: string): void {
  dir = folder;
}

/**
 * One lane, with the event Live stores for the value before the first point.
 * @param target - AutomationTarget id the lane moves
 * @param opening - Value before the first point; null leaves that event out
 * @param events - The lane's points
 * @param tag - Event element name
 * @returns The envelope's XML
 */
export function envelope(
  target: number,
  opening: number | boolean | null,
  events: Event[] = [],
  tag: "FloatEvent" | "BoolEvent" | "EnumEvent" = "FloatEvent",
): string {
  const all: Event[] = opening == null ? events : [[PAST, opening], ...events];
  const xml = all.map(([time, value, curve]) => {
    const controls = curve
      ?.map((c, i) => `CurveControl${i < 2 ? 1 : 2}${"XY"[i % 2]}="${c}"`)
      .join(" ");

    return `<${tag} Id="0" Time="${time}" Value="${value}" ${controls ?? ""} />`;
  });

  return `<AutomationEnvelope Id="0">
    <EnvelopeTarget><PointeeId Value="${target}" /></EnvelopeTarget>
    <Automation><Events>${xml.join("")}</Events></Automation>
  </AutomationEnvelope>`;
}

/**
 * A parameter record.
 * @param tag - Element name
 * @param target - AutomationTarget id
 * @param range - MidiControllerRange, when the parameter stores one
 * @returns The record's XML
 */
export function record(
  tag: string,
  target: number,
  range?: [number, number],
): string {
  const rangeXml = range
    ? `<MidiControllerRange><Min Value="${range[0]}" /><Max Value="${range[1]}" /></MidiControllerRange>`
    : "";

  return `<${tag}><Manual Value="0" />${rangeXml}<AutomationTarget Id="${target}" /></${tag}>`;
}

/**
 * A track.
 * @param name - Track name
 * @param parts - Its XML pieces
 * @param parts.tag - Track element name
 * @param parts.extra - Elements directly under the track
 * @param parts.mixer - Mixer parameter records
 * @param parts.devices - Device elements
 * @param parts.envelopes - Lanes
 * @returns The track's XML
 */
export function track(
  name: string,
  {
    tag = "MidiTrack",
    extra = "",
    mixer = "",
    devices = "",
    envelopes = [] as string[],
  } = {},
): string {
  return `<${tag} Id="${name.length}">
    <Name><EffectiveName Value="${name}" /></Name>${extra}
    <AutomationEnvelopes><Envelopes>${envelopes.join("")}</Envelopes></AutomationEnvelopes>
    <DeviceChain>
      <Mixer>${mixer}</Mixer>
      <DeviceChain><Devices>${devices}</Devices></DeviceChain>
    </DeviceChain>
  </${tag}>`;
}

interface WriteOptions {
  tempo?: Event[];
  meter?: Event[];
  meterOpening?: number | null;
}

/**
 * Write a Set. The main track always has the tempo (id 8) and time signature
 * (id 10) lanes, as Live's Sets do.
 * @param tracks - Track XML
 * @param options - Main track lanes
 * @param options.tempo - Tempo points
 * @param options.meter - Time signature points
 * @param options.meterOpening - See envelope
 * @returns The .als path
 */
export function writeSet(
  tracks: string[] = [],
  {
    tempo = [] as Event[],
    meter = [] as Event[],
    meterOpening = FOUR_FOUR,
  }: WriteOptions = {},
): string {
  const main = track("Main", {
    tag: "MainTrack",
    mixer: record("Tempo", 8, [60, 200]) + record("TimeSignature", 10),
    envelopes: [
      envelope(8, 120, tempo),
      envelope(10, meterOpening, meter, "EnumEvent"),
    ],
  });
  const file = path.join(dir, `set-${fileCount++}.als`);

  writeFileSync(
    file,
    gzipSync(`<?xml version="1.0" encoding="UTF-8"?>
<Ableton Creator="Ableton Live 12.0"><LiveSet>
  <Tracks>${tracks.join("")}</Tracks>${main}
</LiveSet></Ableton>`),
  );

  return file;
}

/**
 * Read a Set's automation.
 * @param file - The .als path
 * @param options - readAls options besides include
 * @param options.bars - Bar range
 * @param options.maxPoints - Points per lane
 * @returns The Set summary
 */
export function read(
  file: string,
  options: { bars?: string; maxPoints?: number } = {},
): Result {
  return readAls(file, { include: ["automation"], ...options }) as Result;
}

/**
 * The lanes of the first track.
 * @param file - The .als path
 * @param options - See read
 * @returns Its lanes
 */
export function lanes(file: string, options = {}): Lane[] {
  return read(file, options).tracks[0]?.automation ?? [];
}

/**
 * A Set whose only lane is a volume lane on one track.
 * @param events - Its points
 * @param opening - Value before the first point
 * @returns The .als path
 */
export function volumeSet(events: Event[], opening = 1): string {
  return writeSet([
    track("Keys", {
      mixer: record("Volume", 1),
      envelopes: [envelope(1, opening, events)],
    }),
  ]);
}
