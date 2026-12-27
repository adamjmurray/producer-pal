// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { computeSourceHash, readSourceHash } from "../source-hash.ts";
import { joinPage, splitPage } from "../split-page.ts";

describe("computeSourceHash", () => {
  it("is stable for the same inputs", () => {
    expect(computeSourceHash(["page", "glossary"])).toBe(
      computeSourceHash(["page", "glossary"]),
    );
  });

  it("changes with any input, and when text moves between inputs", () => {
    const hashes = [
      ["page", "glossary"],
      ["page!", "glossary"],
      ["page", "glossary!"],
      ["pageg", "lossary"],
    ].map((inputs) => computeSourceHash(inputs));

    expect(new Set(hashes).size).toBe(4);
  });
});

describe("readSourceHash", () => {
  it("reads back what joinPage wrote, even an all-digit hash", () => {
    const page = joinPage(
      { frontmatter: "title: Hallo", body: "Text" },
      "0123",
    );

    expect(readSourceHash(page)).toBe("0123");
  });

  it("returns undefined for a page without one", () => {
    expect(readSourceHash("---\ntitle: Hallo\n---\n")).toBeUndefined();
    expect(readSourceHash("no frontmatter")).toBeUndefined();
  });
});

describe("splitPage", () => {
  it("drops the keys that steer translation", () => {
    expect(
      splitPage(
        '---\ntitle: Hi\ntranslate: true\nlayout: home\nsourceHash: "ab"\n---\n\nBody\n',
      ),
    ).toStrictEqual({ frontmatter: "title: Hi\nlayout: home", body: "Body" });
  });

  it("refuses a page without frontmatter", () => {
    expect(() => splitPage("# Title")).toThrow("no frontmatter");
  });
});
