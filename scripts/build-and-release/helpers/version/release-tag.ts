// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

/**
 * @param version - A version, without the "v"
 * @returns Its git tag
 */
export function releaseTag(version: string): string {
  return `v${version}`;
}

/**
 * @param version - A version, without the "v"
 * @returns True for a candidate (`X.Y.Z-rcN`)
 */
export function isPrerelease(version: string): boolean {
  return version.includes("-");
}

/**
 * Explain what to do when a version's tag already exists.
 *
 * @param version - The version being tagged
 * @returns Detail lines for fail()
 */
export function existingTagHelp(version: string): string[] {
  // A candidate is handed out once pushed, so a moved tag would leave testers
  // with files nothing can tell apart.
  if (isPrerelease(version)) {
    return [
      "Don't move a candidate's tag. Cut the next one: npm run version:bump:rc",
    ];
  }

  const tag = releaseTag(version);

  return [
    "If the release PR isn't merged yet, delete the old tag, then run `npm run tag`:",
    `   git push origin --delete ${tag}`,
    `   git tag -d ${tag}`,
    "Otherwise the version is spent: it's a patch release. See",
    '"Urgent fix after a release" in dev/process/releasing.md.',
  ];
}
