// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { existingTagHelp, releaseTag } from "../../version/release-tag.ts";

/**
 * Check that origin has the version's tag, on the commit release/ was built
 * from.
 *
 * @param lsRemote - Output of `git ls-remote --tags origin <tag> <tag>^{}`
 * @param version - The release's version
 * @param commit - The short commit of the build
 * @returns Refusal lines (headline first), or null when the tag is right
 */
export function checkRemoteTag(
  lsRemote: string,
  version: string,
  commit: string,
): string[] | null {
  const tag = releaseTag(version);
  const refs = new Map(
    lsRemote
      .split("\n")
      .filter((line) => line !== "")
      .map((line) => {
        const [sha = "", ref = ""] = line.split("\t");

        return [ref, sha];
      }),
  );
  // A signed tag is its own object; the ^{} line is the commit it points at.
  const target = refs.get(`refs/tags/${tag}^{}`);

  if (target == null && refs.has(`refs/tags/${tag}`)) {
    return [
      `${tag} on origin is a plain tag, so it can't be signed.`,
      ...existingTagHelp(version),
    ];
  }

  if (target == null) {
    return [
      `${tag} is not on origin.`,
      "GitHub would create the tag itself, unsigned. Make it and push it first:",
      "   npm run tag",
      `   git push origin HEAD ${tag}`,
    ];
  }

  if (!target.startsWith(commit)) {
    return [
      `${tag} on origin points at ${target.slice(0, 7)}, but release/ was built from ${commit}.`,
      ...existingTagHelp(version),
    ];
  }

  return null;
}
