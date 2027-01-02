// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { checkRemoteTag } from "./remote-tag.ts";

const SIGNED = [
  "5a3bf276a7b8\trefs/tags/v2.7.0",
  "0db4e1dfe475\trefs/tags/v2.7.0^{}",
].join("\n");

describe("checkRemoteTag", () => {
  it("accepts a signed tag on the build's commit", () => {
    expect(checkRemoteTag(SIGNED, "2.7.0", "0db4e1d")).toBeNull();
  });

  it("refuses a plain tag, which can't be signed", () => {
    const refusal = checkRemoteTag(
      "0db4e1dfe475\trefs/tags/v2.7.0",
      "2.7.0",
      "0db4e1d",
    )?.join("\n");

    expect(refusal).toContain("v2.7.0 on origin is a plain tag");
  });

  it("refuses a tag origin doesn't have", () => {
    const refusal = checkRemoteTag("", "2.7.0", "0db4e1d")?.join("\n");

    expect(refusal).toContain("v2.7.0 is not on origin");
    expect(refusal).toContain("git push origin HEAD v2.7.0");
  });

  it("refuses a tag on another commit", () => {
    const refusal = checkRemoteTag(SIGNED, "2.7.0", "abc1234")?.join("\n");

    expect(refusal).toContain("points at 0db4e1d");
    expect(refusal).toContain("built from abc1234");
    expect(refusal).toContain("git push origin --delete v2.7.0");
  });
});
