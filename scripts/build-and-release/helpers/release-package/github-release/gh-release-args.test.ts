// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { createReleaseArgs, uploadReleaseArgs } from "./gh-release-args.ts";

const assets = ["release/a.amxd", "release/b.zip"];

describe("createReleaseArgs", () => {
  it("drafts a candidate as a pre-release", () => {
    expect(
      createReleaseArgs({
        version: "2.7.1-rc1",
        notesFile: "notes.md",
        assets,
      }),
    ).toStrictEqual([
      "release",
      "create",
      "v2.7.1-rc1",
      "--draft",
      "--verify-tag",
      "--prerelease",
      "--title",
      "2.7.1-rc1",
      "--notes-file",
      "notes.md",
      ...assets,
    ]);
  });

  it("drafts a GA release without the pre-release flag", () => {
    const args = createReleaseArgs({
      version: "2.7.1",
      notesFile: "notes.md",
      assets,
    });

    expect(args).toContain("--draft");
    expect(args).not.toContain("--prerelease");
  });
});

describe("uploadReleaseArgs", () => {
  it("replaces the files and touches nothing else", () => {
    expect(uploadReleaseArgs("2.7.1", assets)).toStrictEqual([
      "release",
      "upload",
      "v2.7.1",
      "--clobber",
      ...assets,
    ]);
  });
});
