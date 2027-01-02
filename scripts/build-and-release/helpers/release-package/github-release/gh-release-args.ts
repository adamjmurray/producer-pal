// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { isPrerelease, releaseTag } from "../../version/release-tag.ts";

/**
 * The `gh` arguments that create a draft release.
 *
 * @param options - What to release
 * @param options.version - The release's version
 * @param options.notesFile - File holding the description
 * @param options.assets - Files to attach
 * @returns Arguments for `gh`
 */
export function createReleaseArgs(options: {
  version: string;
  notesFile: string;
  assets: string[];
}): string[] {
  const { version, notesFile, assets } = options;

  return [
    "release",
    "create",
    releaseTag(version),
    "--draft",
    // Without this, gh creates a missing tag itself, unsigned.
    "--verify-tag",
    ...(isPrerelease(version) ? ["--prerelease"] : []),
    "--title",
    version,
    "--notes-file",
    notesFile,
    ...assets,
  ];
}

/**
 * The `gh` arguments that replace a draft release's files.
 *
 * @param version - The release's version
 * @param assets - Files to attach over the old ones
 * @returns Arguments for `gh`
 */
export function uploadReleaseArgs(version: string, assets: string[]): string[] {
  return ["release", "upload", releaseTag(version), "--clobber", ...assets];
}
