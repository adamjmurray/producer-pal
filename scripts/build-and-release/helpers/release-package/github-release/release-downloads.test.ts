// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import {
  githubRepoUrl,
  releaseDownloadUrl,
  tarballFilename,
} from "./release-downloads.ts";

describe("githubRepoUrl", () => {
  it.each([
    "git+https://github.com/owner/repo.git",
    "https://github.com/owner/repo",
  ])("reads %s", (url) => {
    expect(githubRepoUrl(url)).toBe("https://github.com/owner/repo");
  });

  it("refuses anything else", () => {
    expect(() => githubRepoUrl("git@github.com:owner/repo.git")).toThrow(
      "Not a GitHub repository URL",
    );
  });
});

describe("releaseDownloadUrl", () => {
  it.each(["2.7.1-rc1", "2.7.1"])("points at the %s tarball", (version) => {
    expect(releaseDownloadUrl(version, tarballFilename(version))).toBe(
      `https://github.com/adamjmurray/producer-pal/releases/download/v${version}/producer-pal-${version}.tgz`,
    );
  });
});
