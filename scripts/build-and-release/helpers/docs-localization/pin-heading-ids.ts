// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { type MarkdownRenderer } from "vitepress";
import { readPageStructure } from "./page-structure.ts";
import { type PageParts } from "./split-page.ts";

/** The optional end of a `## Heading ##`. */
const CLOSING_HASHES = /\s+#+\s*$/;

/**
 * Give each translated heading its English anchor (`## Demos {#demos}`), so a
 * link to `/some-page#section` works in every language.
 * @param md - VitePress Markdown renderer
 * @param source - The English page
 * @param translation - The translated page, already checked to have the same
 *   headings
 * @returns The translated page with its anchors set
 */
export function pinHeadingIds(
  md: MarkdownRenderer,
  source: PageParts,
  translation: PageParts,
): PageParts {
  const { headings } = readPageStructure(md, source.body);
  const lines = translation.body.split("\n");

  for (const [i, { line }] of readPageStructure(
    md,
    translation.body,
  ).headings.entries()) {
    const text = lines[line]
      ?.replace(CLOSING_HASHES, "")
      .replace(/\s*{#[^}]*}\s*$/, "")
      .replace(CLOSING_HASHES, "");

    lines[line] = `${text} {#${headings[i]?.id}}`;
  }

  return { ...translation, body: lines.join("\n") };
}
