// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { livePath } from "#src/shared/live-api-path-builders.ts";
import { MAX_AUTO_CREATED_SCENES } from "#src/tools/constants.ts";
import { createdRange } from "#src/tools/shared/helpers/created-range.ts";
import { markSetChanged } from "#src/tools/shared/write-pipeline/set-changed.ts";

/**
 * Creates the scenes a clip destination past the last one needs. A slot path
 * says on its own what to make, so every tool that writes into one makes them
 * the same way and reports the same thing.
 * @param sceneIndex - The scene the destination names (0-based)
 * @param liveSet - The Live Set, when the caller already has it
 * @returns The scenes created ("s8", or "s8-s9" for a run), or null when the
 * scene was already there
 * @throws Error when the scene is past the auto-create cap
 */
export function createMissingScenes(
  sceneIndex: number,
  liveSet: LiveAPI = LiveAPI.from(livePath.liveSet),
): string | null {
  const pastCap = sceneCapReason(sceneIndex);

  if (pastCap != null) {
    throw new Error(pastCap);
  }

  const sceneCount = liveSet.getChildIds("scenes").length;

  if (sceneIndex < sceneCount) {
    return null;
  }

  // The scenes stay whatever the write then does, even when a later one fails.
  for (let index = sceneCount; index <= sceneIndex; index++) {
    liveSet.call("create_scene", -1);
    markSetChanged();
  }

  return createdRange("s", sceneCount, sceneIndex);
}

/**
 * Why a clip destination's scene can't be reached, or null when it can.
 * @param sceneIndex - The scene the destination names (0-based)
 * @returns The reason when it is past the auto-create cap, else null
 */
export function sceneCapReason(sceneIndex: number): string | null {
  return sceneIndex >= MAX_AUTO_CREATED_SCENES
    ? `scene "s${sceneIndex}" is out of range: scenes auto-create only through "s${MAX_AUTO_CREATED_SCENES - 1}"`
    : null;
}

/**
 * A failed target's reason, naming the scenes made for it: they stay in the
 * Set even though nothing landed.
 * @param reason - Why the target failed
 * @param created - The scenes created, or null when none were
 * @returns The reason, with the scenes appended when there are any
 */
export function withCreatedScenes(
  reason: string,
  created: string | null,
): string {
  if (created == null) {
    return reason;
  }

  return reason.endsWith(".")
    ? `${reason} Created ${created} to reach it.`
    : `${reason}; created ${created} to reach it`;
}
