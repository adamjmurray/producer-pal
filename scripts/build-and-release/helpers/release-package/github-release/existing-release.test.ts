// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { planRelease, readExistingRelease } from "./existing-release.ts";

const url = "https://github.com/owner/repo/releases/tag/v1";

describe("readExistingRelease", () => {
  it("reads a release", () => {
    expect(
      readExistingRelease({
        status: 0,
        stdout: JSON.stringify({ isDraft: true, url }),
        stderr: "",
      }),
    ).toStrictEqual({ isDraft: true, url });
  });

  it("returns null when the tag has no release", () => {
    expect(
      readExistingRelease({
        status: 1,
        stdout: "",
        stderr: "release not found\n",
      }),
    ).toBeNull();
  });

  it.each([
    ["HTTP 401: Bad credentials", "Bad credentials"],
    ["", "gh release view failed"],
  ])("throws on any other failure (%j)", (stderr, message) => {
    expect(() =>
      readExistingRelease({ status: 1, stdout: "", stderr }),
    ).toThrow(message);
  });
});

describe("planRelease", () => {
  it("creates a release when there is none", () => {
    expect(planRelease(null, "2.7.1")).toStrictEqual({ action: "create" });
  });

  it("replaces a draft's files", () => {
    expect(planRelease({ isDraft: true, url }, "2.7.1")).toStrictEqual({
      action: "replace-files",
      url,
    });
  });

  it.each([
    ["2.7.1-rc1", "npm run version:bump:rc"],
    ["2.7.1", "patch release"],
  ])("refuses when %s is published", (version, advice) => {
    const plan = planRelease({ isDraft: false, url }, version);

    expect(plan.action).toBe("refuse");
    expect(JSON.stringify(plan)).toContain(`v${version} is already published`);
    expect(JSON.stringify(plan)).toContain(advice);
  });
});
