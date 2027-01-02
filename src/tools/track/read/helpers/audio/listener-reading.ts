// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { probePluginHost } from "#src/live-api-adapter/protocols/plugin-host-v8-protocol.ts";
import { UNFREEZE_ADVICE } from "#src/tools/shared/arrangement/tracks/frozen-track.ts";
import { lastMixChange } from "./mix-change.ts";

/** What a listener on a frozen track has to say, in place of its silence. */
export const FROZEN_UNHEARD = `a frozen track can't be measured, since Live plays its freeze audio in place of the devices; ${UNFREEZE_ADVICE}.`;

/** The bands a listener measures, low to high. */
export const LISTENER_BANDS = [
  "sub",
  "bass",
  "lmid",
  "mid",
  "pres",
  "bril",
  "air",
] as const;

export type ListenerBand = (typeof LISTENER_BANDS)[number];

/** Side vs mid in dB; null when there's no side to speak of, "silent" when nothing plays. */
export type SideMid = number | null | "silent";

/** The numbers for the measured bars of a range (see listener.js). */
export interface AudioMetrics {
  /** How much audio the bars hold */
  seconds: number;
  /** How long the bars last; absent from listeners built before it */
  fullSeconds?: number;
  peak: number;
  /** K-weighted loudness, with quiet bars left out */
  lufs: number;
  /** 10th, 50th and 95th percentile of the 400 ms loudness; absent from older listeners, and from a range with under two audible windows */
  lufsSpread?: [number, number, number];
  /** Median crest (dB) of the ~100 ms slices with the highest peaks; absent from older listeners, and with no slices or only silence */
  spike?: number;
  crest: number;
  corr: number;
  lowCorr: number;
  /** Side vs mid in dB per band; null for a mono band */
  width: Record<"lo" | "mid" | "hi", SideMid>;
  /** dBFS per band, the mean of left and right power; mid only from older listeners */
  absBands: Record<ListenerBand, number>;
  /** dB per band, relative to all bands together */
  bands: Record<ListenerBand, number>;
  tilt: number;
  clipped: number;
  /** Percent of samples above -3, -6, ... -24 dBFS; absent from older listeners */
  above?: number[];
  /** dBFS per band, left and right; absent from listeners built before them */
  bandsL?: Record<ListenerBand, number>;
  bandsR?: Record<ListenerBand, number>;
  /** L/R correlation per band; absent from listeners built before it */
  bandCorr?: Record<ListenerBand, number>;
}

/** What a PPal Analyzer answers for a bar range. */
export interface ListenerReading {
  /** The bars read */
  range: BarRange;
  /** The bars in the range it has numbers for, e.g. "1-4, 7" */
  measuredBars: string;
  /** Every bar it has numbers for, e.g. "1-8"; empty before it hears any */
  allBars: string;
  /** The bars of its latest launch, e.g. "1-2"; absent from older listeners */
  latestBars?: string;
  /** Absent when it measured none of the range */
  metrics?: AudioMetrics;
  /** When its oldest and newest bars were heard, in ms; absent from older listeners */
  heardAt?: [first: number, last: number];
  /** The Session clip slot read, for a slot read */
  slot?: number;
  /** Every Session clip slot it heard; absent from older listeners */
  slots?: number[];
  /** It holds bars heard on another track, left out of this reading */
  moved?: true;
}

/**
 * What an analyzer sends: its reading, with the metrics laid flat. `listener` is
 * the device's old name, which 2.7.0 devices answer with.
 */
export type ListenerReply = Omit<ListenerReading, "metrics" | "heardAt"> &
  Partial<AudioMetrics> & {
    success: true;
    listener: true;
    firstHeardAt?: number;
    lastHeardAt?: number;
  };

/** A bar range, 1-based and inclusive. */
export type BarRange = [from: number, to: number];

/** What to read: song bars, or a Session clip slot's latest run of bars. */
export type AudioTarget = BarRange | { slot: number };

/** The listener device's own loudness gate (`ABSOLUTE_GATE_LUFS` in listener.js): below it nothing was audible. */
export const SILENCE_LUFS = -70;

// A band this far below the loudest picks up its neighbours' audio and reads
// high, so its level is only a ceiling.
const CEILING_BELOW_DB = 25;

/**
 * Whether a band's level is only a ceiling: its true level is that or quieter.
 * @param m - A reading's numbers
 * @param band - The band
 * @returns True for a band 25+ dB below the loudest
 */
export function isCeiling(m: AudioMetrics, band: ListenerBand): boolean {
  const loudest = Math.max(...LISTENER_BANDS.map((b) => m.absBands[b]));

  return m.absBands[band] <= loudest - CEILING_BELOW_DB;
}

/**
 * The first listener among the devices, with its reading of the range. Users
 * can rename a device, so it asks every Max audio effect: the others don't
 * answer, and an unanswered ask returns at once.
 * @param devices - A track's top-level devices
 * @param range - Bars or slot to read; null reads every bar it measured
 * @returns The listener's id and reading, or undefined when there is none
 */
export function findListenerReading(
  devices: LiveAPI[],
  range: AudioTarget | null,
): { id: string; reading: ListenerReading } | undefined {
  for (const device of devices) {
    if (device.getProperty("class_name") !== "MxDeviceAudioEffect") {
      continue;
    }

    const reading = askListener(device.id, range);

    if (reading != null) {
      return { id: device.id, reading };
    }
  }

  return undefined;
}

/**
 * Ask one device for its reading of a bar range.
 * @param deviceId - The device to ask
 * @param range - Bars or slot to read; null reads every bar it measured
 * @returns Its reading, or null when it isn't a listener
 */
export function askListener(
  deviceId: string,
  range: AudioTarget | null,
): ListenerReading | null {
  // The old name stays: 2.7.0 devices answer only this op.
  const reply = probePluginHost(deviceId, "listener_read", askFor(range));

  if (reply?.success !== true || reply.listener !== true) {
    return null;
  }

  const answer = reply as unknown as ListenerReply;

  // The metrics come only for a range with measured bars.
  return {
    range: answer.range,
    measuredBars: answer.measuredBars,
    allBars: answer.allBars,
    ...(answer.latestBars != null && { latestBars: answer.latestBars }),
    ...(answer.slot != null && { slot: answer.slot }),
    ...(answer.slots != null && { slots: answer.slots }),
    ...(answer.moved && { moved: answer.moved }),
    ...(answer.lufs != null && { metrics: metricsOf(answer as AudioMetrics) }),
    ...(answer.firstHeardAt != null &&
      answer.lastHeardAt != null && {
        heardAt: [answer.firstHeardAt, answer.lastHeardAt],
      }),
  };
}

// A side this far under the mid is no side: Live's Complex warp mode leaves a
// mono file's sides a hair apart.
const MONO_BELOW_DB = -100;

function metricsOf(m: AudioMetrics): AudioMetrics {
  const { lo, mid, hi } = m.width;

  return { ...m, width: { lo: sideOf(lo), mid: sideOf(mid), hi: sideOf(hi) } };
}

function sideOf(db: SideMid): SideMid {
  return typeof db === "number" && db < MONO_BELOW_DB ? null : db;
}

/**
 * @param text - "1-8", "5", or a Session clip slot "s2"
 * @returns What to read, or null when the text is none of those
 */
export function parseAudioTarget(text?: string): AudioTarget | null {
  const slot = text?.match(/^\s*s(\d+)\s*$/i);

  return slot == null ? parseBarRange(text) : { slot: Number(slot[1]) };
}

/**
 * @param text - "1-8" or "5"
 * @returns The range, or null when the text isn't one (bars start at 1)
 */
export function parseBarRange(text?: string): BarRange | null {
  const match = text?.match(/^\s*(\d+)\s*(?:-\s*(\d+))?\s*$/);

  if (match == null) {
    return null;
  }

  const from = Number(match[1]);
  const to = match[2] == null ? from : Number(match[2]);

  return from >= 1 && to >= from ? [from, to] : null;
}

// Bars heard for less than this share of their length are called partial.
const FULL_SHARE = 0.95;

/**
 * Whether a reading's bars were heard before Producer Pal last changed the Set.
 * @param reading - A listener's reading
 * @returns "before", "partly before", "after", or undefined with no change or
 * no times to compare
 */
export function heardVsChange(
  reading: ListenerReading,
): "before" | "partly before" | "after" | undefined {
  const change = lastMixChange();
  const at = reading.heardAt;

  if (change == null || at == null) {
    return undefined;
  }

  if (at[1] < change) {
    return "before";
  }

  return at[0] < change ? "partly before" : "after";
}

/**
 * Name a reading's bars, with how much of them it heard.
 * @param reading - A listener's reading
 * @param timing - Which heard-before-or-after notes to add
 * @returns e.g. "bars 1-4 (7.3 s)", "bars 1-8 (measured 1-2, 3.7 s)",
 * "bar 5 (partial: 0.9 of 1.8 s)" or "bars 1-4 (7.3 s, before your
 * last change)"
 */
export function barsHeard(
  reading: ListenerReading,
  timing: "none" | "before" | "all" = "before",
): string {
  const [from, to] = reading.range;
  const span = from === to ? `${from}` : `${from}-${to}`;
  const bars = from === to ? `bar ${span}` : `bars ${span}`;
  const m = reading.metrics;

  if (reading.slot != null) {
    return m == null
      ? `clip s${reading.slot}: nothing measured${slotsHeard(reading, " (clips measured: ", ")")}`
      : `clip s${reading.slot} (${bars}, ${heardTime(reading, m, timing)})`;
  }

  if (m == null) {
    return reading.allBars === ""
      ? `${bars}: nothing measured`
      : `${bars}: nothing measured (measured: ${reading.allBars})`;
  }

  const some =
    reading.measuredBars === span ? "" : `measured ${reading.measuredBars}, `;

  return `${bars} (${some}${heardTime(reading, m, timing)})`;
}

// How long it heard, and whether before Producer Pal's last change.
function heardTime(
  reading: ListenerReading,
  m: AudioMetrics,
  timing: "none" | "before" | "all",
): string {
  const time =
    m.fullSeconds != null && m.seconds < m.fullSeconds * FULL_SHARE
      ? `partial: ${m.seconds} of ${m.fullSeconds} s`
      : `${m.seconds} s`;

  const when = timing === "none" ? undefined : heardVsChange(reading);
  const note =
    when == null || (when === "after" && timing !== "all")
      ? ""
      : `, ${when} your last change`;

  return `${time}${note}`;
}

// "s0, s3" wrapped in the given text, or "" when it heard no slot.
function slotsHeard(
  reading: ListenerReading,
  before: string,
  after: string,
): string {
  const slots = reading.slots ?? [];

  const names = slots.map((slot) => "s" + String(slot)).join(", ");

  return slots.length === 0 ? "" : before + names + after;
}

/**
 * How bars get played for a listener: by the caller when it has ppal-playback,
 * which stops by itself.
 * @param canPlay - Whether the caller can use ppal-playback
 * @param what - The bars, as the object of "play"
 * @returns e.g. "ask the user to play them"
 */
export function playBars(canPlay: boolean, what = "them"): string {
  return canPlay
    ? `play ${what} (ppal-playback play-arrangement with endTime; Session clip/scene: endAfter)`
    : `ask the user to play ${what}`;
}

/**
 * What to do about a range with nothing measured. Models asked for a Session
 * clip's own bars, so when other bars were measured, point at those.
 * @param reading - A reading with no metrics
 * @param canPlay - Whether the caller can use ppal-playback
 * @param hasSlots - Whether the track has clip slots: a regular track
 * @returns e.g. "bars 1-2: nothing measured (measured: 12-16). Bars count…"
 */
export function unheard(
  reading: ListenerReading,
  canPlay: boolean,
  hasSlots = true,
): string {
  return `${barsHeard(reading)}. ${unheardNext(reading, canPlay, hasSlots)}`;
}

function unheardNext(
  reading: ListenerReading,
  canPlay: boolean,
  hasSlots: boolean,
): string {
  const first = reading.slots?.[0];

  // Playing the clip would never fill a slot read on the main or a return track.
  if (reading.slot != null && !hasSlots) {
    return "This track has no clip slots: read bars instead.";
  }

  if (reading.slot != null) {
    return canPlay
      ? "Play it (ppal-playback play-session-clips with endAfter), then read again."
      : "Ask the user to launch it and let it play, then read again.";
  }

  if (first != null) {
    return `This track played Session clips${slotsHeard(reading, " (", ")")}: read one with analysisRange "s${first}".`;
  }

  return reading.allBars === ""
    ? `${sentence(playBars(canPlay))}, then read again.`
    : `Bars count song time, which runs on while Session clips loop, so read analysisRange "${reading.latestBars ?? latestRange(reading.allBars)}" now.`;
}

/**
 * @param text - A phrase
 * @returns It with a capital first letter
 */
export function sentence(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

// For listeners that don't say: the highest run of measured bars in "1-4, 9-12".
function latestRange(allBars: string): string {
  return allBars.slice(allBars.lastIndexOf(",") + 1).trim();
}

// The listener_read params for a target.
function askFor(range: AudioTarget | null): Record<string, number> {
  if (range == null) {
    return {};
  }

  return "slot" in range
    ? { slot: range.slot }
    : { from: range[0], to: range[1] };
}
