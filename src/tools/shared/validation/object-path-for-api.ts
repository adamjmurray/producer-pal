// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { midiToNoteName } from "#src/shared/pitch.ts";
import { drumChainSegmentNamer } from "#src/tools/shared/device/helpers/path/device-drumpad-navigation.ts";
import { extractDevicePath } from "#src/tools/shared/device/helpers/path/device-path-builders.ts";
import { type ArrangementLane } from "./helpers/object-path-position.ts";
import {
  arrangementPath,
  arrangementPositionPath,
  returnSlotPath,
  slotPath,
} from "./helpers/object-paths.ts";
import { formatObjectPath } from "./object-path.ts";

const SCENE = /^live_set scenes (\d+)$/;
const CLIP_SLOT = /^live_set tracks (\d+) clip_slots (\d+)/;
const RETURN_CLIP_SLOT = /^live_set return_tracks (\d+) clip_slots (\d+)/;
const TAKE_LANE = /^live_set tracks (\d+) take_lanes (\d+)$/;
const ARRANGEMENT_CLIP =
  /^live_set tracks (\d+)(?: take_lanes (\d+))? arrangement_clips \d+$/;
const DRUM_PAD_TAIL = / drum_pads \d+$/;
/** The collection segment an object sits in, so its parent's path is the rest. */
const OWN_LIVE_SEGMENT = / (?:devices|(?:return_)?chains) \d+$/;
/** A drum pad segment: the one place a path has a second spelling. */
const DRUM_PAD_SEGMENT = /(?:^|\/)p[^/]/;
/** A drum chain's own spelling, which takes two segments where others take one. */
const OWN_DRUM_CHAIN = /\/p[^/]+\/c\d+$/;
/** A path the device grammar spells in full — nothing hangs below its last segment. */
const WHOLE_DEVICE_PATH =
  /^live_set (?:tracks \d+|return_tracks \d+|master_track)(?: (?:devices|chains|return_chains) \d+)*$/;

/**
 * The path a live object spells, so a write result can hand back the address of
 * what it just wrote, and the next call can paste it straight into a `path`.
 *
 * An arrangement clip is named in full — `t0[5|1]`, `t0/l1[5|1]` — which costs
 * a `start_time` read and the song meter, where every other kind formats from
 * indices already in hand.
 * @param api - The object to name
 * @returns The path, or undefined for an object the grammar can't spell
 */
export function objectPathForApi(api: LiveAPI): string | undefined {
  // An object that resolved to nothing reports an empty path.
  const path = api.path;

  if (!path) {
    return undefined;
  }

  const scene = SCENE.exec(path);

  if (scene) {
    return formatObjectPath({ kind: "scene", sceneIndex: Number(scene[1]) });
  }

  const slot = CLIP_SLOT.exec(path);

  if (slot) {
    return slotPath(Number(slot[1]), Number(slot[2]));
  }

  const returnSlot = RETURN_CLIP_SLOT.exec(path);

  if (returnSlot) {
    return returnSlotPath(Number(returnSlot[1]), Number(returnSlot[2]));
  }

  const lane = TAKE_LANE.exec(path);

  if (lane) {
    return arrangementPath(Number(lane[1]), Number(lane[2]));
  }

  const arrangementClip = ARRANGEMENT_CLIP.exec(path);

  if (arrangementClip) {
    return arrangementClipPath(
      api,
      Number(arrangementClip[1]),
      arrangementClip[2],
    );
  }

  return devicePathForApi(api, path);
}

/**
 * Whether an id still names the object at the path a result gave it. Looked up
 * fresh every time, never off an object the caller kept: a dead one goes on
 * reporting its id, and `exists()` with it, so only a new lookup reads the
 * empty path that says it is gone (dev/live-api/object-reuse.md).
 * @param id - The id the result reported
 * @param path - The path the result reported
 * @returns True when the object is still there
 */
export function stillAtPath(id: string, path: string): boolean {
  return objectPathForApi(LiveAPI.from(id)) === path;
}

/** A container a call named by path, with the object that spelling resolved to. */
export interface WrittenContainer {
  /** The object the spelling resolved to — must be `api`'s direct parent, and
   * null when the spelling resolved to nothing.
   * A thunk, because most calls never reach the check: building a LiveAPI is
   * the expensive path the object pool exists to avoid, and a
   * comma-separated toPath would pay it once per destination. */
  container: () => LiveAPI | null;
  /** How the call spelled it. */
  path: string;
}

/**
 * The path as a spreadable field, so a result omits the key entirely rather
 * than carrying an undefined one.
 *
 * `written` names the object's direct parent as the call spelled it, and that
 * spelling is used in place of the derived one. Only a pad spelling is
 * substituted — it is the one path with a second numbering. See
 * dev/specs/tool-behavior/object-paths/results-and-errors.md.
 * @param api - The object to name
 * @param written - The call's spelling of the object's parent, if any
 * @returns `{ path }`, or `{}` for an object the grammar can't spell
 */
export function pathField(
  api: LiveAPI,
  written?: WrittenContainer,
): { path?: string } {
  const path = objectPathForApi(api);

  if (path == null) {
    return {};
  }

  if (written == null || !DRUM_PAD_SEGMENT.test(written.path)) {
    return { path };
  }

  const parentPath = api.path.replace(OWN_LIVE_SEGMENT, "");

  // Substitute only a spelling that really is this object's parent, or it
  // would rename the object rather than respell it. An unchanged path means
  // the strip found no segment of the object's own to remove.
  return parentPath !== api.path && parentPath === written.container()?.path
    ? { path: written.path + ownSegments(path) }
    : { path };
}

/**
 * Put an object's current path on an entry, keeping the old one when the object
 * has none now. Ids don't shift when a call adds or removes tracks, so a path
 * written earlier in the call is read again from the id.
 * @param target - The entry, or a part of it, changed in place
 * @param id - The object's id
 */
export function refreshPath(
  target: { path?: string },
  id: string | undefined,
): void {
  if (id == null) {
    return;
  }

  const path = objectPathForApi(LiveAPI.from(id));

  if (path != null) {
    target.path = path;
  }
}

/**
 * How a warning names the object it was working on. Both spellings, always: the
 * model addressed the object by one of them and can't be expected to map the
 * other back.
 * @param api - The object the warning is about
 * @returns `t1/d0 (id 7)`, or `id 7` alone when the grammar can't spell a path
 */
export function targetLabel(api: LiveAPI): string {
  return spellTarget(objectPathForApi(api), api.id);
}

/**
 * A clip's track index, or a refusal naming the clip when it has none.
 * @param clip - The clip
 * @param what - What to call the clip in the message
 * @returns The clip's track index
 */
export function requireTrackIndex(clip: LiveAPI, what = "clip"): number {
  const trackIndex = clip.trackIndex;

  if (trackIndex == null) {
    throw new Error(`no track for ${what} ${targetLabel(clip)}`);
  }

  return trackIndex;
}

/**
 * A scene's index, or a refusal naming the scene when it has none.
 * @param scene - The scene
 * @returns The scene's index
 */
export function requireSceneIndex(scene: LiveAPI): number {
  const sceneIndex = scene.sceneIndex;

  if (sceneIndex == null) {
    throw new Error(`no scene index for ${targetLabel(scene)}`);
  }

  return sceneIndex;
}

/**
 * {@link targetLabel} for an object already read into a result, which carries
 * both spellings itself.
 * @param result - A tool result, with an `id` and the `path` it spells
 * @returns `t1/d0 (id 7)`, or `id 7` alone when the result has no path
 */
export function resultLabel(result: { id?: unknown; path?: unknown }): string {
  return spellTarget(
    typeof result.path === "string" ? result.path : undefined,
    String(result.id),
  );
}

/**
 * How a warning names a target the caller addressed by path, which may not have
 * resolved to anything. Both spellings when it did — falling back to the
 * caller's path for an object the grammar can't spell — and the caller's own,
 * quoted, when it resolved to nothing: there is no id for what isn't there.
 * @param api - The object the path resolved to, if any
 * @param written - The path as the caller wrote it
 * @returns `t1/d0 (id 7)`, or the written path in quotes
 */
export function pathTargetLabel(
  api: LiveAPI | null | undefined,
  written: string,
): string {
  if (api == null) {
    return `"${written}"`;
  }

  return spellTarget(objectPathForApi(api) ?? written, api.id);
}

/**
 * The parent half of a path a warning spells out for a child that has no id of
 * its own — a drum pad, a device slot a copy failed to fill. Not
 * {@link targetLabel}: another segment can't be appended past its id.
 * @param api - The object the child hangs off
 * @returns Its path (`t1/d0`), or `id 7` when it has no path to spell
 */
export function pathPrefix(api: LiveAPI): string {
  return objectPathForApi(api) ?? `id ${api.id}`;
}

// --- Helpers below main exports ---

/**
 * The tail of a derived path that names the object itself, so everything above
 * it can be replaced by the call's own spelling of the parent.
 * @param path - The derived path
 * @returns The object's own segment(s), e.g. "/d0" or "/pC1/c1"
 */
function ownSegments(path: string): string {
  const last = path.lastIndexOf("/");

  return path.slice(
    OWN_DRUM_CHAIN.test(path) ? path.lastIndexOf("/", last - 1) : last,
  );
}

/**
 * The path an arrangement clip spells: its lane, plus where it starts.
 * @param api - The clip
 * @param trackIndex - Its track's index
 * @param laneIndex - Its take lane's index, or undefined on the main lane
 * @returns The path (e.g. "t0[5|1]" or "t0/l1[5|1]")
 */
function arrangementClipPath(
  api: LiveAPI,
  trackIndex: number,
  laneIndex: string | undefined,
): string {
  const lane: ArrangementLane =
    laneIndex == null
      ? { kind: "track", trackIndex }
      : { kind: "take-lane", trackIndex, laneIndex: Number(laneIndex) };

  return arrangementPositionPath(lane, api.getProperty("start_time") as number);
}

/**
 * The one spelling every warning names a target by.
 * @param path - The object's path, if the grammar spells one
 * @param id - The object's Live API id
 * @returns `t1/d0 (id 7)`, or `id 7` alone
 */
function spellTarget(path: string | undefined, id: string): string {
  return path == null ? `id ${id}` : `${path} (id ${id})`;
}

/**
 * The path a device-chain object spells. A pad is asked its own note rather
 * than read off its index, matching drumPadIdsByNote's refusal to trust the
 * collection order.
 * @param api - The object to name
 * @param path - Its Live API path
 * @returns The path, or undefined when a pad segment sits mid-path
 */
function devicePathForApi(api: LiveAPI, path: string): string | undefined {
  const padTail = DRUM_PAD_TAIL.exec(path);

  if (padTail) {
    const note = midiToNoteName(api.getProperty("note") as number);
    const rack = extractDevicePath(path.slice(0, padTail.index));

    // A real DrumPad.note is 0-127, so midiToNoteName should never come back
    // null here — but the invariant lives three files away, and unguarded this
    // spells "…/pnull", which a model can paste back into a `path` param.
    return rack == null || note == null ? undefined : `${rack}/p${note}`;
  }

  // A pad segment above the object (".. drum_pads 36 chains 0 ..") names a
  // chain whose rack-relative index we'd have to go looking for. Say nothing
  // rather than hand back the wrong chain. Live normally hands back the
  // rack-relative path instead, so this is the rare shape that kept one.
  if (path.includes(" drum_pads ")) {
    return undefined;
  }

  // A parameter, a mixer, a send — anything hanging below the last device or
  // chain segment. extractDevicePath walks past what it doesn't recognize, so
  // it would answer with the ancestor's path, and a warning would then pair
  // that path with this object's id as if they named the same thing.
  if (!WHOLE_DEVICE_PATH.test(path)) {
    return undefined;
  }

  // Name a drum chain the way reads do — "pC1/c0", not "c3" — for the chain
  // itself and anything hanging below it. The namer only costs a rack read
  // where a "chains N" segment actually appears in path, so a plain device
  // path (no chain ancestor) or one under a non-drum rack pays nothing extra.
  return extractDevicePath(path, drumChainSegmentNamer(api)) ?? undefined;
}
