// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { existingTagHelp, isPrerelease, releaseTag } from "./release-tag.ts";

describe("releaseTag", () => {
  it("prefixes the version with v", () => {
    expect(releaseTag("2.7.1-rc1")).toBe("v2.7.1-rc1");
  });
});

describe("isPrerelease", () => {
  it.each([
    ["2.7.1-rc1", true],
    ["2.7.1", false],
  ])("%s -> %s", (version, expected) => {
    expect(isPrerelease(version)).toBe(expected);
  });
});

describe("existingTagHelp", () => {
  it("says to cut the next candidate, never to move the tag", () => {
    const help = existingTagHelp("2.7.1-rc1").join("\n");

    expect(help).toContain("npm run version:bump:rc");
    expect(help).not.toContain("--delete");
  });

  it("says how to move a GA tag before the merge", () => {
    const help = existingTagHelp("2.7.1").join("\n");

    expect(help).toContain("git push origin --delete v2.7.1");
    expect(help).toContain("git tag -d v2.7.1");
    expect(help).toContain("patch release");
  });
});
