// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { changedDeviceEnvelope } from "#src/tools/clip/envelopes/targets/device-envelopes.ts";
import { isParamSent } from "#src/tools/shared/helpers/target-notes.ts";
import { isSwitchedOff } from "#src/tools/shared/validation/lists/refuse-no-write.ts";
import { type ClipUpdateArgs } from "../call/clip-update-args.ts";

/**
 * Params that change what Live renders into a frozen track's audio. The rest
 * are heard (a trim plays another slice of that audio) or make no sound.
 */
const RENDERED_PARAMS = [
  "notes",
  "transforms",
  "preTransforms",
  "code",
  "quantize",
  "quantizeGrid",
  "quantizePitch",
  "duplicateLoop",
  "gainDb",
  "pitchShift",
  "warpMode",
  "warping",
  "warpOp",
] as const satisfies ReadonlyArray<keyof ClipUpdateArgs>;

/**
 * Whether an update changed something of a clip that its track won't play while
 * frozen. An envelope counts by where it landed: the track's own mixer plays
 * live, its devices don't.
 * @param args - The update-clip args
 * @param ignored - The params that did nothing on this clip
 * @param entry - The clip's entry
 * @returns True when the change isn't heard on a frozen track
 */
export function unheardClipWrite(
  args: ClipUpdateArgs,
  ignored: ReadonlySet<string>,
  entry: object,
): boolean {
  return (
    changedDeviceEnvelope(entry) ||
    RENDERED_PARAMS.some(
      (param) =>
        isParamSent(args[param]) &&
        !isSwitchedOff(param, args[param]) &&
        !ignored.has(param),
    )
  );
}
