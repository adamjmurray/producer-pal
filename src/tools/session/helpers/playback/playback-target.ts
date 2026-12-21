// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { emitWarning } from "#src/shared/max/v8-max-console.ts";
import {
  type NamedSlotPath,
  sessionClipTargets,
  type SlotPayload,
} from "./session-clips/session-clip-targets.ts";
import {
  namedParam,
  refuseNamedTwice,
} from "#src/tools/shared/helpers/param-presence.ts";
import { foldTargetParams } from "#src/tools/shared/validation/lists/target-lists.ts";
import { targetEntries } from "#src/tools/shared/helpers/target-entries.ts";
import {
  idDoesNotExist,
  publishedType,
} from "#src/tools/shared/validation/id-validation.ts";
import {
  formatObjectPath,
  type ObjectPath,
} from "#src/tools/shared/validation/object-path.ts";
import { pathError } from "#src/tools/shared/validation/helpers/object-path-lexer.ts";
import {
  namedHiddenPath,
  parseObjectPathList,
  requireClipSlotPath,
} from "#src/tools/shared/validation/helpers/object-paths.ts";
import {
  returnClipsExist,
  RETURN_CLIPS_NEED_LIVE_13,
} from "#src/tools/shared/clip/slot-contents/return-track-clips.ts";
import { parseSlotList } from "#src/tools/shared/validation/position-parsing.ts";
import { targetLabel } from "#src/tools/shared/validation/object-path-for-api.ts";
import { type Target } from "#src/tools/shared/write-pipeline/write-pipeline-types.ts";

export interface PlaybackTarget {
  /** The one scene to play, agreed by every param that named one */
  sceneIndex: number | null;
  /** The clip slots every target param named, in call order */
  clips: Array<Target<SlotPayload>>;
}

export interface PlaybackTargetParams {
  id?: string;
  /** Hidden alias for id */
  ids?: string;
  path?: string;
  /** Hidden alias for path */
  paths?: string;
  slots?: string;
  sceneIndex?: number;
}

/** The param a target came from, and its value, for shape errors */
interface PathSource {
  label: string;
  input: string;
}

/**
 * What `path` or the deprecated `slots` named. They accept different spellings
 * but parse to the same kind of entry, so everything downstream narrows once.
 */
interface PathInput {
  entries: ObjectPath[];
  source: PathSource | null;
}

/** A scene one param named, and how it named it, for disagreement errors */
interface SceneRef {
  scene: number;
  source: string;
}

/** The one targeting action that takes a scene. The others take clips. */
const PLAY_SCENE = "play-scene";

/** The actions that read a target. The rest act on the transport alone. */
const TARGETING_ACTIONS = new Set([
  PLAY_SCENE,
  "play-session-clips",
  "play-session-clips-synced",
  "stop-session-clips",
]);

/**
 * Resolve what the target params name: one scene for play-scene, or session
 * positions ("t0/s1") for the clip actions. play-scene settles on a single
 * scene every param agrees on; the clip actions name a set, so `id` and a path
 * union.
 * @param action - The playback action, which decides whether a target applies
 * @param params - The raw target params
 * @param params.id - Comma-separated clip IDs, or scene IDs for play-scene
 * @param params.ids - Hidden alias for id
 * @param params.path - A scene, or comma-separated clip slots
 * @param params.paths - Hidden alias for path
 * @param params.slots - Deprecated comma-separated trackIndex/sceneIndex positions
 * @param params.sceneIndex - Scene index, an alternative to a "s<scene>" path
 * @returns What the params named, null where they named nothing
 */
export function resolvePlaybackTarget(
  action: string,
  { id, ids, path, paths, slots, sceneIndex }: PlaybackTargetParams,
): PlaybackTarget {
  // The transport actions take no target, and playback() has already refused
  // one that was sent.
  if (!TARGETING_ACTIONS.has(action)) {
    return { sceneIndex: null, clips: [] };
  }

  const folded = foldTargetParams({ id, ids, path, paths });
  const { id: namedIds, path: namedPaths, idParam, pathParam } = folded;

  for (const [param, value] of [
    [pathParam, namedPaths],
    ["slots", slots],
  ] as const) {
    refuseNamedTwice({ param, value, noun: "scene", also: { sceneIndex } });
  }

  const { entries, source } = readPathParam(namedPaths, slots, pathParam);

  if (action === PLAY_SCENE) {
    return {
      sceneIndex: resolveSceneTarget(
        pathSceneRefs(entries, source),
        sceneIndex,
        namedIds,
        idParam,
      ),
      clips: [],
    };
  }

  const clips = sessionClipTargets(
    namedIds,
    slotPathsFrom(action, entries, source),
    { idParam, pathParam },
  );

  return { sceneIndex: null, clips };
}

// --- Helpers below main exports ---

/**
 * Read `path` or the deprecated `slots` as parsed entries.
 * @param path - A scene, or comma-separated clip slots
 * @param slots - Deprecated comma-separated trackIndex/sceneIndex positions
 * @param pathParam - The name the path was sent under
 * @returns The entries named and which param named them, or nothing when
 *   neither did
 */
function readPathParam(
  path: string | undefined,
  slots: string | undefined,
  pathParam: string,
): PathInput {
  const named = namedParam(path, pathParam);
  const legacy = namedHiddenPath(slots, "slots");

  refuseNamedTwice({
    param: pathParam,
    value: named,
    noun: "clips",
    also: { slots: legacy },
    hint: "slots is deprecated",
  });

  if (named != null) {
    return {
      entries: parseObjectPathList(named, pathParam),
      source: { label: pathParam, input: named },
    };
  }

  if (legacy == null) {
    return { entries: [], source: null };
  }

  return {
    entries: parseSlotList(legacy, "slots").map(
      ({ trackIndex, sceneIndex }) => ({
        kind: "slot" as const,
        trackIndex,
        sceneIndex,
      }),
    ),
    source: { label: "slots", input: legacy },
  };
}

/**
 * The scene each path entry names. A clip slot names the scene it sits
 * in: play-scene fires the whole scene whatever track the path sits on, so the
 * track is surplus, not a contradiction, and dropping it beats refusing a
 * caller who already told us the scene.
 * @param entries - What the path param named
 * @param source - The param that named them, or null when neither did
 * @returns One ref per entry
 */
function pathSceneRefs(
  entries: ObjectPath[],
  source: PathSource | null,
): SceneRef[] {
  if (source == null) {
    return [];
  }

  return entries.map((entry) => {
    const onReturn = entry.kind === "return-slot";

    if (onReturn && !returnClipsExist()) {
      throw pathError(
        source.label,
        formatObjectPath(entry),
        RETURN_CLIPS_NEED_LIVE_13,
      );
    }

    if (onReturn || entry.kind === "scene" || entry.kind === "slot") {
      return { scene: entry.sceneIndex, source: quoteEntry(entry, source) };
    }

    // Every other shape is missing the scene rather than carrying a spare one,
    // so there is nothing to recover.
    throw pathError(
      source.label,
      formatObjectPath(entry),
      `names no scene; action "${PLAY_SCENE}" takes a scene "s<scene>" ` +
        `or a clip slot "t<track>/s<scene>"`,
    );
  });
}

/**
 * Name one entry the way the param that carried it is written. The deprecated
 * `slots` rejects path spelling, so quoting `t0/s1` back at a `slots` caller
 * hands them a value that param won't take.
 * @param entry - One entry the path param named
 * @param source - The param that named it
 * @returns The param and the entry, quoted (e.g. `path "t0/s1"`)
 */
function quoteEntry(entry: ObjectPath, source: PathSource): string {
  return `${source.label} "${spellEntry(entry, source)}"`;
}

/**
 * One entry in the spelling the param that carried it uses.
 * @param entry - One entry the path param named
 * @param source - The param that named it
 * @returns The entry, spelled that param's way (e.g. `t0/s1`)
 */
function spellEntry(entry: ObjectPath, source: PathSource): string {
  return source.label === "slots" && entry.kind === "slot"
    ? `${entry.trackIndex}/${entry.sceneIndex}`
    : formatObjectPath(entry);
}

/**
 * The clip slots each path entry names, for the actions that act on
 * clips rather than a whole scene.
 * @param action - The playback action
 * @param entries - What the path param named
 * @param source - The param that named them, or null when neither did
 * @returns One slot per entry, paired with the caller's spelling of it
 */
function slotPathsFrom(
  action: string,
  entries: ObjectPath[],
  source: PathSource | null,
): NamedSlotPath[] {
  if (source == null) {
    return [];
  }

  return entries.map((entry) => {
    assertClipPath(action, entry, source);

    // Live 12 has no such slot: that entry is skipped and the rest go on.
    if (entry.kind === "return-slot") {
      return returnClipsExist()
        ? {
            value: spellEntry(entry, source),
            position: {
              returnIndex: entry.returnIndex,
              sceneIndex: entry.sceneIndex,
            },
          }
        : {
            value: spellEntry(entry, source),
            skip: RETURN_CLIPS_NEED_LIVE_13,
          };
    }

    return {
      value: spellEntry(entry, source),
      position: requireClipSlotPath(entry, source.label),
    };
  });
}

/**
 * Settle on the one scene to play. Every param that can name a scene gets a
 * vote: `path`, `sceneIndex`, and each id in `id`. Only one scene plays at a
 * time, so params naming different scenes are refused rather than ranked —
 * picking a winner would silently drop half of what the caller asked for.
 * @param pathRefs - The scenes the path param named, one per entry
 * @param sceneIndex - The `sceneIndex` param
 * @param ids - The normalized `id` param
 * @param idParam - The name the ids were sent under
 * @returns The scene to play, or null when nothing named one
 */
function resolveSceneTarget(
  pathRefs: SceneRef[],
  sceneIndex: number | undefined,
  ids: string | undefined,
  idParam: string,
): number | null {
  const refs: SceneRef[] = [...pathRefs];

  if (sceneIndex != null) {
    refs.push({ scene: sceneIndex, source: `sceneIndex ${sceneIndex}` });
  }

  const { found, problems } = idSceneRefs(ids, idParam);

  refs.push(...found);

  // With no scene to play, an id's own reason is the answer, not a lesser one.
  if (refs.length === 0 && problems.length > 0) {
    throw new Error(problems.join("; "));
  }

  // Otherwise another param still names the scene, so a bad id is warned.
  for (const problem of problems) {
    emitWarning(problem);
  }

  // Keep the first param to name each scene, so the error names one source per
  // scene rather than repeating a scene the caller named two ways.
  const distinct = new Map<number, string>();

  for (const { scene, source } of refs) {
    if (!distinct.has(scene)) {
      distinct.set(scene, source);
    }
  }

  if (distinct.size > 1) {
    const named = [...distinct]
      .map(([scene, source]) => `scene ${scene} from ${source}`)
      .join(", ");

    throw new Error(`action "${PLAY_SCENE}" plays one scene, but got ${named}`);
  }

  return refs[0]?.scene ?? null;
}

/**
 * The scene each id names: a scene id names itself, and a session clip or clip
 * slot id names the scene it sits in. An id naming no scene is set aside with
 * the reason, for the caller to warn or refuse on.
 * @param ids - The normalized `id` param
 * @param idParam - The name the ids were sent under
 * @returns One ref per id that names a scene, and why each other one doesn't
 */
function idSceneRefs(
  ids: string | undefined,
  idParam: string,
): {
  found: SceneRef[];
  problems: string[];
} {
  const found: SceneRef[] = [];
  const problems: string[] = [];

  if (ids == null) {
    return { found, problems };
  }

  for (const id of targetEntries(ids, idParam)) {
    const object = LiveAPI.from(id);

    if (!object.exists()) {
      problems.push(idDoesNotExist(id, undefined, idParam));
      continue;
    }

    // A return-track clip names the scene its slot sits in, like any other.
    const sceneIndex = object.sceneIndex ?? object.returnClipSlotIndex;

    // Arrangement clips and everything off the session grid land here. Say
    // what would work, since "found clip" alone reads as a contradiction to a
    // caller who was asked for a clip id.
    if (sceneIndex == null) {
      const type = publishedType(object.type);
      const kind = type == null ? "" : ` (found ${type})`;

      problems.push(
        `${targetLabel(object)} is in no scene${kind}; ` +
          `action "${PLAY_SCENE}" takes a scene id or a session clip id`,
      );
      continue;
    }

    found.push({ scene: sceneIndex, source: `${idParam} "${id}"` });
  }

  return { found, problems };
}

/**
 * Refuse a path entry that names a scene when the action acts on clips. The
 * reverse of the play-scene recovery: a scene is missing the track, so there is
 * nothing to drop, and firing clips one at a time isn't what launching a scene
 * does anyway.
 * @param action - The playback action
 * @param entry - One entry the path param named
 * @param source - The param that named it
 */
function assertClipPath(
  action: string,
  entry: ObjectPath,
  source: PathSource,
): void {
  if (entry.kind !== "scene") {
    return;
  }

  const wholeScene = action.startsWith("play-session-clips")
    ? `, or use action "${PLAY_SCENE}" for the whole scene`
    : "";

  throw pathError(
    source.label,
    formatObjectPath(entry),
    `names a scene; action "${action}" takes clip slots ` +
      `"t<track>/s<scene>" (e.g., "t0/s${entry.sceneIndex}")${wholeScene}`,
  );
}
