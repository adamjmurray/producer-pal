// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { isPrerelease, releaseTag } from "../../version/release-tag.ts";

/** A GitHub release that already exists for the tag. */
export interface ExistingRelease {
  isDraft: boolean;
  url: string;
}

/** What `gh release view` left behind. */
export interface GhResult {
  status: number | null;
  stdout: string;
  stderr: string;
}

/** What to do about the GitHub release. */
export type ReleasePlan =
  | { action: "create" }
  | { action: "replace-files"; url: string }
  | { action: "refuse"; lines: string[] };

/**
 * Read `gh release view <tag> --json isDraft,url`.
 *
 * @param result - How gh exited and what it printed
 * @returns The release, or null when the tag has none
 * @throws If gh failed for any other reason, such as being signed out. Treating
 *   that as "none" could create a second draft.
 */
export function readExistingRelease(result: GhResult): ExistingRelease | null {
  if (result.status === 0) {
    return JSON.parse(result.stdout) as ExistingRelease;
  }

  if (result.stderr.trim() === "release not found") {
    return null;
  }

  throw new Error(result.stderr.trim() || "gh release view failed");
}

/**
 * Decide whether to create the release, replace a draft's files, or refuse.
 *
 * @param existing - The release the tag has now, or null
 * @param version - The release's version
 * @returns The plan
 */
export function planRelease(
  existing: ExistingRelease | null,
  version: string,
): ReleasePlan {
  if (existing == null) {
    return { action: "create" };
  }

  if (existing.isDraft) {
    return { action: "replace-files", url: existing.url };
  }

  return {
    action: "refuse",
    lines: [
      `${releaseTag(version)} is already published: ${existing.url}`,
      "Never replace files under a published version: people may have them.",
      ...(isPrerelease(version)
        ? [
            "Cut the next candidate: npm run version:bump:rc",
            'See "Fixing a candidate" in dev/process/releasing.md.',
          ]
        : [
            "The version is spent, so a fix is a patch release.",
            'See "Urgent fix after a release" in dev/process/releasing.md.',
          ]),
    ],
  };
}
