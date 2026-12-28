// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { findIncludedPartials } from "../schedule/included-partials.ts";

let docsDir: string;

beforeEach(() => {
  docsDir = mkdtempSync(path.join(tmpdir(), "docs-partials-"));
});

afterEach(() => {
  rmSync(docsDir, { recursive: true, force: true });
});

/**
 * @param files - Text by path under the test's docs folder
 */
function writeDocs(files: Record<string, string>): void {
  for (const [file, text] of Object.entries(files)) {
    const target = path.join(docsDir, file);

    mkdirSync(path.dirname(target), { recursive: true });
    writeFileSync(target, text);
  }
}

describe("findIncludedPartials", () => {
  it("lists each partial once, in a later stage than the partials it includes", () => {
    writeDocs({
      "index.md": "<!--@include: ./_partials/steps.md-->",
      "guide/start.md":
        "1. <!-- @include: ../_partials/save.md{1,2} -->\n<!--@include: @/_partials/steps.md#top-->",
      "_partials/steps.md":
        "<!--@include: ./save.md-->\n<!--@include: ./add.md-->",
      "_partials/save.md": "Save it.",
      "_partials/add.md": "Add it.",
    });

    expect(
      findIncludedPartials(docsDir, ["index", "guide/start"]),
    ).toStrictEqual([["_partials/save", "_partials/add"], ["_partials/steps"]]);
    expect(findIncludedPartials(docsDir, ["guide/start"])).toStrictEqual([
      ["_partials/save", "_partials/add"],
      ["_partials/steps"],
    ]);
  });

  it("uses the deepest include to pick the stage", () => {
    writeDocs({
      "index.md": "<!--@include: ./_partials/install.md-->",
      "_partials/install.md":
        "<!--@include: ./steps.md-->\n<!--@include: ./save.md-->",
      "_partials/steps.md": "<!--@include: ./save.md-->",
      "_partials/save.md": "Save it.",
    });

    expect(findIncludedPartials(docsDir, ["index"])).toStrictEqual([
      ["_partials/save"],
      ["_partials/steps"],
      ["_partials/install"],
    ]);
  });

  it("leaves out generated files, other file types and files outside docs", () => {
    writeDocs({
      "index.md":
        "<!--@include: ./_generated/schema.md-->\n<!--@include: ./snippet.txt-->\n<!--@include: ../README.md-->\nNo includes here.",
    });

    expect(findIncludedPartials(docsDir, ["index"])).toStrictEqual([]);
  });

  it("stops at partials that include each other", () => {
    writeDocs({
      "index.md": "<!--@include: ./_partials/a.md-->",
      "_partials/a.md": "<!--@include: ./b.md-->",
      "_partials/b.md": "<!--@include: ./a.md-->",
    });

    expect(findIncludedPartials(docsDir, ["index"])).toStrictEqual([
      ["_partials/b"],
      ["_partials/a"],
    ]);
  });
});
