// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { releaseTag } from "../../version/release-tag.ts";
import pkg from "../../../../../package.json" with { type: "json" };

/** The project's page on GitHub, which every download URL is under. */
export const REPO_URL = githubRepoUrl(pkg.repository.url);

/**
 * @param version - The release's version
 * @param filename - A file attached to the release
 * @returns Where the file downloads from once the release is published
 */
export function releaseDownloadUrl(version: string, filename: string): string {
  return `${REPO_URL}/releases/download/${releaseTag(version)}/${filename}`;
}

/**
 * @param version - The release's version
 * @returns The file name `npm pack` gives the npm package
 */
export function tarballFilename(version: string): string {
  return `producer-pal-${version}.tgz`;
}

/**
 * Turn package.json's repository URL into the repo's web address.
 *
 * @param repositoryUrl - Such as `git+https://github.com/owner/repo.git`
 * @returns Such as `https://github.com/owner/repo`
 * @throws If it isn't an https GitHub URL
 */
export function githubRepoUrl(repositoryUrl: string): string {
  const url = repositoryUrl.replace(/^git\+/, "").replace(/\.git$/, "");

  if (!/^https:\/\/github\.com\/[^/]+\/[^/]+$/.test(url)) {
    throw new Error(`Not a GitHub repository URL: ${repositoryUrl}`);
  }

  return url;
}
