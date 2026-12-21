// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { livePath } from "#src/shared/live-api-path-builders.ts";
import { type Notation } from "#src/shared/notation.ts";
import { returnClipsExist } from "#src/tools/shared/clip/slot-contents/return-track-clips.ts";
import {
  readOneClip,
  type ReadClipResult,
} from "#src/tools/clip/read/read-clip.ts";
import { sceneDisplayName } from "#src/tools/scene/helpers/scene-slots.ts";
import {
  expandWildcardIncludes,
  parseIncludeArray,
  READ_SCENE_DEFAULTS,
} from "#src/tools/shared/tool-framework/include-params.ts";
import {
  namedIdParam,
  namedParam,
} from "#src/tools/shared/helpers/param-presence.ts";
import {
  round2dp,
  roundDisplayValue,
} from "#src/tools/shared/helpers/rounding.ts";
import {
  idOrPathRequired,
  refuseIdElsewhere,
  validateIdType,
} from "#src/tools/shared/validation/id-validation.ts";
import {
  readFanOut,
  type ReadResult,
} from "#src/tools/shared/validation/lists/read-fan-out.ts";
import { type TargetNames } from "#src/tools/shared/validation/lists/target-lists.ts";
import { sceneApiAtPath } from "#src/tools/shared/validation/path-target-lookup.ts";
import { pathField } from "#src/tools/shared/validation/object-path-for-api.ts";

interface ReadSceneArgs {
  sceneIndex?: number;
  id?: string;
  /** Hidden alias for id */
  ids?: string;
  path?: string;
  /** Hidden alias for path */
  paths?: string;
  /** Hidden alias for id */
  sceneId?: string;
  /** @internal The names `id` and `path` were sent under, set by the fan-out */
  targetNames?: TargetNames;
  include?: string[];
  /**
   * Clips in this scene, when the caller already knows. A Live Set read counts
   * every clip slot for its tracks anyway, and counting again here would
   * build the whole grid a second time.
   */
  clipCount?: number;
}

interface ReadSceneResult {
  id: string | null;
  path?: string;
  name: string | null;
  color?: string | null;
  tempo?: unknown;
  timeSignature?: string | null;
  triggered?: boolean;
  clips?: object[];
  clipCount?: number;
}

/**
 * A clip as a scene read returns it. The track name is not in the clip's path
 * ("t0/s3" says which track, not which one it is), so a caller asking what a
 * scene holds would need a second read to learn what plays what.
 */
type SceneClip = ReadClipResult & { trackName?: string };

/**
 * Read comprehensive information about the scene(s) a call names
 * @param args - The parameters
 * @param args.id - Comma-separated scene IDs to read
 * @param args.ids - Hidden alias for id
 * @param args.path - Comma-separated scene paths to read instead of ids
 * @param args.paths - Hidden alias for path
 * @param args.include - Array of data to include
 * @param context - Internal context object (supplies the active notation)
 * @returns One scene, or one entry per scene named
 */
export function readScene(
  args: ReadSceneArgs = {},
  context: Partial<ToolContext> = {},
): ReadResult<ReadSceneResult> {
  return readFanOut(
    args,
    {
      object: "scene",
      idAlias: "sceneId",
      oneTargetParams: ["sceneIndex"],
      indexParams: ["sceneIndex"],
      deadline: context.deadline,
    },
    (one) => readOneScene(one, context),
  );
}

/**
 * Read comprehensive information about one scene
 * @param args - The parameters
 * @param args.sceneIndex - Scene index (0-based)
 * @param args.id - Scene ID to directly access any scene
 * @param args.path - Scene path to read instead of an id (e.g. "s3")
 * @param args.include - Array of data to include
 * @param args.clipCount - Clips in this scene, when the caller already counted them
 * @param context - Internal context object (supplies the active notation)
 * @returns Result object with scene information
 */
export function readOneScene(
  args: ReadSceneArgs = {},
  context: Partial<ToolContext> = {},
): ReadSceneResult {
  const { sceneIndex } = args;
  const sceneId = namedIdParam(args.id, args.sceneId, "sceneId");
  const scenePath = namedParam(args.path, "path");

  // Validate parameters
  if (sceneId == null && scenePath == null && sceneIndex == null) {
    throw new Error(idOrPathRequired("scene"));
  }

  const { includeClips, includeColor } = parseIncludeArray(
    args.include,
    READ_SCENE_DEFAULTS,
  );
  const liveSet = LiveAPI.from(livePath.liveSet);

  let scene: LiveAPI;
  let resolvedSceneIndex: number | null | undefined = sceneIndex;

  if (sceneId != null || scenePath != null) {
    // Validate an id names a scene; a path says so by its own spelling
    scene =
      sceneId != null
        ? sceneById(sceneId, sceneIndex, args.targetNames?.idParam)
        : sceneApiAtPath(scenePath as string, args.targetNames?.pathParam);

    // Determine scene index from the scene's Live path
    resolvedSceneIndex = scene.sceneIndex;
  } else {
    // sceneIndex guaranteed defined here: null-check at function start covers the id==null case
    scene = LiveAPI.from(livePath.scene(sceneIndex as number));
  }

  if (!scene.exists()) {
    throw new Error(`no scene at "s${String(resolvedSceneIndex)}"`);
  }

  const isTempoEnabled = (scene.getProperty("tempo_enabled") as number) > 0;
  const isTimeSignatureEnabled =
    (scene.getProperty("time_signature_enabled") as number) > 0;

  const result: ReadSceneResult = {
    id: scene.id,
    ...pathField(scene),
    name: sceneDisplayName(scene, resolvedSceneIndex as number),
    ...(includeColor && { color: scene.getColor() }),
  };

  // Only include tempo/timeSignature when enabled
  if (isTempoEnabled) {
    result.tempo = roundDisplayValue(scene.getProperty("tempo"), round2dp);
  }

  if (isTimeSignatureEnabled) {
    result.timeSignature = scene.timeSignature;
  }

  // Only include triggered when scene is triggered
  const isTriggered = (scene.getProperty("is_triggered") as number) > 0;

  if (isTriggered) {
    result.triggered = true;
  }

  if (includeClips) {
    const clips = readSceneClips(
      liveSet,
      resolvedSceneIndex,
      expandWildcardIncludes(args.include, READ_SCENE_DEFAULTS),
      context.notation,
    );

    result.clips = clips;
  } else {
    // Lightweight clip counting — only check existence instead of reading full clip properties
    result.clipCount =
      args.clipCount ?? countSceneClips(liveSet, resolvedSceneIndex as number);
  }

  return result;
}

/**
 * Read every clip in a scene, one per track, naming the track each sits on.
 * @param liveSet - LiveAPI reference to the live set
 * @param sceneIndex - Scene index (0-based)
 * @param include - Include array for the nested clip reads
 * @param notation - Active notation for nested clip note formatting
 * @returns The scene's clips, skipping empty slots
 */
function readSceneClips(
  liveSet: LiveAPI,
  sceneIndex: number | null | undefined,
  include?: string[],
  notation?: Notation,
): SceneClip[] {
  const clips: SceneClip[] = [];

  for (const [trackIndex] of liveSet.getChildIds("tracks").entries()) {
    const clip: SceneClip = readOneClip(
      {
        trackIndex,
        sceneIndex,
        slotValidated: true,
        include,
      },
      { notation },
    );

    if (clip.id == null) {
      continue;
    }

    // Only for slots that hold something — an empty grid would otherwise pay
    // for a track build per column it has no clip in.
    clip.trackName = LiveAPI.from(livePath.track(trackIndex)).getProperty(
      "name",
    ) as string;

    clips.push(clip);
  }

  // Live 13 return tracks hold a clip per scene too, after the regular tracks.
  for (const returnTrackIndex of returnTrackIndices(liveSet)) {
    const clip: SceneClip = readOneClip(
      { returnTrackIndex, sceneIndex, slotValidated: true, include },
      { notation },
    );

    if (clip.id != null) {
      clip.trackName = LiveAPI.from(
        livePath.returnTrack(returnTrackIndex),
      ).getProperty("name") as string;

      clips.push(clip);
    }
  }

  return clips;
}

/**
 * Count non-empty clips in a scene using lightweight existence checks
 * @param liveSet - LiveAPI reference to the live set
 * @param sceneIndex - Scene index (0-based)
 * @returns Number of non-empty clips
 */
function countSceneClips(liveSet: LiveAPI, sceneIndex: number): number {
  let count = 0;

  for (const [trackIndex] of liveSet.getChildIds("tracks").entries()) {
    const clip = LiveAPI.from(
      livePath.track(trackIndex).clipSlot(sceneIndex).clip(),
    );

    if (clip.exists()) {
      count++;
    }
  }

  for (const returnTrackIndex of returnTrackIndices(liveSet)) {
    if (
      LiveAPI.from(
        livePath.returnTrack(returnTrackIndex).clipSlot(sceneIndex).clip(),
      ).exists()
    ) {
      count++;
    }
  }

  return count;
}

/**
 * The return tracks whose slots a scene read covers: every one on Live 13,
 * none before it, which has no return-track slots to ask.
 * @param liveSet - LiveAPI reference to the live set
 * @returns The return track indices
 */
function returnTrackIndices(liveSet: LiveAPI): number[] {
  return returnClipsExist()
    ? liveSet.getChildIds("return_tracks").map((_id, index) => index)
    : [];
}

/**
 * The scene an id names, refusing a sceneIndex sent beside it that names
 * another.
 * @param sceneId - The id
 * @param sceneIndex - The deprecated index, when the caller sent one too
 * @param idParam - The name the id was sent under
 * @returns The scene
 */
function sceneById(
  sceneId: string,
  sceneIndex: number | undefined,
  idParam = "id",
): LiveAPI {
  const scene = validateIdType(sceneId, "scene", idParam);

  if (sceneIndex != null) {
    refuseIdElsewhere(scene, livePath.scene(sceneIndex), {
      param: "sceneIndex",
      idParam,
      noun: "scene",
    });
  }

  return scene;
}
