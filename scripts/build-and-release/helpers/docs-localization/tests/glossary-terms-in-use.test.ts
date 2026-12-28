// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { TRANSLATED_LOCALES } from "../../../../../docs/.vitepress/localization/locales.ts";
import { glossaryForHash } from "../glossary-for-hash.ts";
import { findIncludedPartials } from "../schedule/included-partials.ts";
import { findTaggedPages } from "../schedule/tagged-pages.ts";

const PROJECT_ROOT = path.join(import.meta.dirname, "../../../../..");
const DOCS_DIR = path.join(PROJECT_ROOT, "docs");

/**
 * Terms no translated page uses yet, so changing them makes nothing due. Remove
 * one when a page starts using it.
 */
const UNUSED_TERMS = [
  "return track",
  "Session View",
  "audio effect",
  "envelope",
];

const pages = findTaggedPages(DOCS_DIR);
const englishTexts = [
  path.join(PROJECT_ROOT, "README.md"),
  ...[...findIncludedPartials(DOCS_DIR, pages).flat(), ...pages].map((page) =>
    path.join(DOCS_DIR, `${page}.md`),
  ),
].map((file) => readFileSync(file, "utf8"));

/**
 * @param glossary - The glossary's Markdown
 * @param english - English text
 * @returns The glossary's English terms that are in the text
 */
function termsIn(glossary: string, english: string): string[] {
  return glossaryForHash(glossary, english)
    .split("\n")
    .filter((line) => line.startsWith("|"))
    .map((row) => row.split("|")[1]?.trim() ?? "");
}

describe("glossary terms", () => {
  it.each(["", ...Object.keys(TRANSLATED_LOCALES)])(
    "are worded as the English pages word them: %s/glossary.md",
    (locale) => {
      const glossary = readFileSync(
        path.join(DOCS_DIR, ".vitepress/localization", locale, "glossary.md"),
        "utf8",
      );
      const used = new Set(
        englishTexts.flatMap((text) => termsIn(glossary, text)),
      );
      // Every term is in the glossary's own text, so this lists them all.
      const unused = termsIn(glossary, glossary).filter(
        (term) => !used.has(term),
      );

      // The shared glossary has no term table
      expect(unused).toStrictEqual(locale === "" ? [] : UNUSED_TERMS);
    },
  );
});
