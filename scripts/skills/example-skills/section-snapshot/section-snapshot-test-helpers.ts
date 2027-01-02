// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { parse } from "node:path";
import { vi } from "vitest";
import { formatNotation } from "#src/notation/barbeat/barbeat-format-notation.ts";
import { interpretNotation } from "#src/notation/barbeat/interpreter/barbeat-interpreter.ts";

type Args = Record<string, unknown>;

/** An arrangement clip. Times are quarter notes; the fake Set is in 4/4. */
export interface FakeClip {
  id: string;
  from: number;
  to: number;
  name?: string;
  color?: string;
  notes?: string;
  mutedNotes?: number;
  muted?: boolean;
  sampleFile?: string;
  /** How long the whole sample plays */
  sampleQuarters?: number;
  gainDb?: number;
  pitchShift?: number;
  warping?: boolean;
  warpMode?: string;
  /** Left out, as a read does, when it matches the Set's */
  scale?: string;
  looping?: boolean;
  start?: string;
  length?: string;
  /** Stands in for what no tool can read, like a fade: lost on a rebuild */
  handEdited?: boolean;
}

export interface FakeTrack {
  id: string;
  name: string;
  type: "midi" | "audio";
  clips: FakeClip[];
  /** Whether the track has a Drum Rack, which changes how notes read */
  drumRack?: boolean;
  isFrozen?: boolean;
  gainDb?: number | string;
  pan?: number;
  panningMode?: "split";
  leftPan?: number;
  rightPan?: number;
  sends?: FakeSend[];
  automation?: string[];
  /** What a read says it couldn't tell */
  detail?: string;
}

export interface FakeSend {
  return: string;
  returnId?: string;
  gainDb: number | string;
}

export interface Logged {
  tool: string;
  args: Args;
}

export interface FakeLive {
  tracks: FakeTrack[];
  calls: Logged[];
  timeSignature: string;
  /** The Set's name; an unsaved Set has none */
  name?: string;
  scale?: string;
  /** Live's version; clips have scales from 12.4.15 */
  version: string;
  /** Why to turn a call down without an error, as Producer Pal does */
  refuse?: (tool: string, args: Args) => string | undefined;
  /** Error text for a call, or undefined to answer normally */
  fail?: (tool: string, args: Args) => string | undefined;
  /** Seen after each call that changes the Set */
  onWrite?: () => void;
}

// Longer than any gap in the tests, so a clip built in place would do damage.
const SAMPLE_QUARTERS = 64;

let nextId = 1000;

/**
 * Stand in for Producer Pal's REST API over a small arrangement. It overwrites
 * as Live does: a clip that lands on others cuts them, and a new audio clip is
 * as long as its sample.
 * @param tracks - The tracks and their clips
 * @returns The Set, which the calls change, and every call made
 */
export function fakeLive(tracks: FakeTrack[]): FakeLive {
  const live: FakeLive = {
    tracks,
    calls: [],
    timeSignature: "4/4",
    name: "Song",
    version: "12.4.15",
  };

  vi.stubGlobal("fetch", (url: string, init: { body: string }) => {
    const tool = url.split("/").pop() ?? "";
    const args = JSON.parse(init.body) as Args;

    live.calls.push({ tool, args });
    let body: unknown;

    try {
      const error = live.fail?.(tool, args);

      if (error != null) {
        throw new Error(error);
      }

      const detail = live.refuse?.(tool, args);
      const result =
        detail == null
          ? answer(live, tool, args)
          : { id: args.id, ok: false, detail };

      body = { result, isError: false };
    } catch (error) {
      body = { result: (error as Error).message, isError: true };
    }

    return Promise.resolve({ ok: true, json: () => Promise.resolve(body) });
  });

  return live;
}

/**
 * @param live - The fake Set
 * @returns The names of the tools called that change it
 */
export function writes(live: FakeLive): string[] {
  return live.calls
    .map((c) => c.tool)
    .filter((t) => !t.includes("-read-") && t !== "ppal-connect");
}

/**
 * @param track - A track
 * @returns Its clips in order, as "name from-to"
 */
export function layout(track: FakeTrack): string[] {
  return track.clips
    .toSorted((a, b) => a.from - b.from)
    .map((c) => `${c.name ?? ""} ${c.from}-${c.to}`);
}

function answer(live: FakeLive, tool: string, args: Args): unknown {
  const ids = typeof args.id === "string" ? args.id.split(",") : [];

  switch (tool) {
    case "ppal-connect":
      return { abletonLiveVersion: live.version };
    case "ppal-read-live-set":
      return {
        name: live.name,
        tempo: 120,
        timeSignature: live.timeSignature,
        scale: live.scale,
        tracks: live.tracks.map((t, i) => ({
          gainDb: 0,
          pan: 0,
          ...t,
          clips: undefined,
          path: `t${i}`,
          arrangementClipCount: t.clips.length,
        })),
        returnTracks: [],
        mainTrack: { id: "main", path: "mt", name: "Main", gainDb: 0, pan: 0 },
      };
    case "ppal-read-track":
      return oneOrMany(
        ids.map((id) => {
          const track = live.tracks.find((t) => t.id === id) as FakeTrack;

          return {
            id,
            type: track.type,
            arrangementClips: track.clips.map((c) => shown(live, track, c)),
          };
        }),
      );
    case "ppal-read-clip":
      return oneOrMany(
        ids.map((id) => {
          const { track, clip } = find(live, id);

          return { ...shown(live, track, clip), notes: printed(track, clip) };
        }),
      );
    case "ppal-delete":
      for (const id of ids) {
        const { track, clip } = find(live, id);

        track.clips = track.clips.filter((c) => c !== clip);
      }

      break;
    case "ppal-create-clip":
      return changed(live, () => ({ id: create(live, args).id }));
    case "ppal-update-clip":
      return changed(live, () =>
        oneOrMany(ids.map((id) => ({ id: update(live, id, args) }))),
      );
    case "ppal-update-track":
      updateTrack(live.tracks.find((t) => t.id === args.id) as FakeTrack, args);
  }

  live.onWrite?.();

  return {};
}

// A send is found by return id first, then by the first return of that name.
function updateTrack(track: FakeTrack, args: Args): void {
  const { sends = [], id: _, ...rest } = args;

  Object.assign(track, rest);

  for (const send of sends as FakeSend[]) {
    const own = track.sends ?? [];
    const target =
      own.find((s) => s.returnId === send.return) ??
      own.find((s) => s.return === send.return);

    Object.assign(target as FakeSend, { gainDb: send.gainDb });
  }
}

function changed(live: FakeLive, write: () => unknown): unknown {
  const result = write();

  live.onWrite?.();

  return result;
}

function oneOrMany(results: unknown[]): unknown {
  return results.length === 1 ? results[0] : results;
}

function find(
  live: FakeLive,
  id: string,
): { track: FakeTrack; clip: FakeClip } {
  for (const track of live.tracks) {
    const clip = track.clips.find((c) => c.id === id);

    if (clip != null) {
      return { track, clip };
    }
  }

  throw new Error(`no clip ${id}`);
}

// As ppal-read-clip prints them: by pitch with a Drum Rack, by time without.
function printed(track: FakeTrack, clip: FakeClip): string | undefined {
  const meter = { timeSigNumerator: 4, timeSigDenominator: 4 };
  const notes = interpretNotation(clip.notes ?? "", meter);

  return (
    formatNotation(notes, { ...meter, drumMode: track.drumRack }) || undefined
  );
}

function shown(live: FakeLive, track: FakeTrack, clip: FakeClip): object {
  const { from, to, notes: _, sampleQuarters, handEdited: __, ...rest } = clip;
  const index = live.tracks.indexOf(track);

  return {
    color: "#FFFFFF",
    timeSignature: "4/4",
    looping: false,
    start: "1|1",
    length: `n${to - from}/4`,
    ...rest,
    path: `t${index}[${position(from)}]`,
    arrangementLength: `n${to - from}/4`,
    ...(track.type === "audio" && {
      sampleLength: (sampleQuarters ?? 0) * 100,
      sampleRate: 44100,
      warping: clip.warping ?? true,
      warpMode: clip.warpMode ?? "beats",
    }),
  };
}

function position(quarters: number): string {
  return `${Math.floor(quarters / 4) + 1}|${(quarters % 4) + 1}`;
}

function quartersAt(text: string): number {
  const [bar, beat] = text.split("|").map(Number) as [number, number];

  return (bar - 1) * 4 + beat - 1;
}

function quartersLong(text: string): number {
  return Number(/^n([\d.]+)\/4$/.exec(text)?.[1]);
}

function create(live: FakeLive, args: Args): FakeClip {
  const [, index, at] = /^t(\d+)\[(.+)\]$/.exec(String(args.path)) ?? [];
  const track = live.tracks[Number(index)] as FakeTrack;
  const from = quartersAt(String(at));
  const sampleQuarters = args.sampleFile == null ? undefined : SAMPLE_QUARTERS;
  const clip: FakeClip = {
    id: String(nextId++),
    from,
    to: from + (sampleQuarters ?? quartersLong(String(args.length))),
    notes: args.notes as string | undefined,
    sampleFile: args.sampleFile as string | undefined,
    sampleQuarters,
    warping: args.warping as boolean | undefined,
    ...newName(args),
  };

  land(track, clip);

  return clip;
}

// As in Live, an audio clip made without a name is called after its file.
function newName({ name, sampleFile }: Args): { name?: string } {
  if (typeof name === "string" && name.trim() !== "") {
    return { name };
  }

  return typeof sampleFile === "string" ? { name: parse(sampleFile).name } : {};
}

// As in Live, lengthening an unwarped clip leaves its end marker behind.
function keepEndMarker(clip: FakeClip, length: unknown): void {
  if (typeof length !== "string" || clip.warping !== false || clip.looping) {
    return;
  }

  const old = clip.to - clip.from;

  clip.length =
    quartersLong(length) > old ? (clip.length ?? `n${old}/4`) : undefined;
}

function update(live: FakeLive, id: string, args: Args): string {
  const { track, clip } = find(live, id);

  if (typeof args.arrangementSplit === "string") {
    for (const point of args.arrangementSplit.split(",")) {
      split(track, quartersAt(point.trim()));
    }

    return id;
  }

  // As in Live, switching warping resets an audio clip to its whole sample.
  if (
    typeof args.warping === "boolean" &&
    args.warping !== (clip.warping ?? true) &&
    clip.sampleQuarters != null
  ) {
    clip.to = clip.from + clip.sampleQuarters;
    land(track, clip);
  }

  if (typeof args.scale === "string") {
    clip.scale = args.scale === (live.scale ?? "") ? undefined : args.scale;
  }

  if (args.preTransforms === "delete") {
    clip.notes = undefined;
  }

  applyFields(clip, args);

  keepEndMarker(clip, args.arrangementLength);

  const span = args.arrangementLength ?? (clip.looping ? null : args.length);

  if (typeof span === "string") {
    clip.to = clip.from + quartersLong(span);
    land(track, clip);
  }

  if (typeof args.toPath === "string") {
    const from = quartersAt(args.toPath.slice(1, -1));
    const moved = { ...clip, from, to: from + clip.to - clip.from };

    moved.id = String(nextId++);
    track.clips = track.clips.filter((c) => c !== clip);
    land(track, moved);

    return moved.id;
  }

  return id;
}

function applyFields(clip: FakeClip, args: Args): void {
  for (const field of [
    "name",
    "color",
    "notes",
    "gainDb",
    "pitchShift",
    "warpMode",
    "warping",
    "looping",
    "start",
    "length",
  ] as const) {
    if (args[field] == null) {
      continue;
    }

    const value = args[field];

    // Live ignores an empty name, so ppal-update-clip can't clear one.
    if (field === "name" && (value as string).trim() === "") {
      continue;
    }

    Object.assign(clip, {
      [field]: typeof value === "string" ? value.replaceAll("\\,", ",") : value,
    });
  }
}

/** Put a clip on the lane, cutting whatever is under it. */
function land(track: FakeTrack, clip: FakeClip): void {
  split(track, clip.from, clip);
  split(track, clip.to, clip);
  track.clips = track.clips.filter(
    (c) => c !== clip && !(c.from >= clip.from && c.to <= clip.to),
  );
  track.clips.push(clip);
}

function split(track: FakeTrack, at: number, except?: FakeClip): void {
  const cut = track.clips.filter(
    (c) => c !== except && c.from < at && c.to > at,
  );

  for (const clip of cut) {
    track.clips.push({ ...clip, id: String(nextId++), from: at });
    clip.to = at;
  }
}
