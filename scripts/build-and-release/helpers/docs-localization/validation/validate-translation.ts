// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { type MarkdownRenderer } from "vitepress";
import { compareAsSet, compareInOrder } from "./compare-items.ts";
import { type PageStructure, readPageStructure } from "../page-structure.ts";
import { type PageParts } from "../split-page.ts";
import { validateFrontmatter } from "./validate-frontmatter.ts";

/**
 * Check that a translation changed only the text.
 * @param md - VitePress Markdown renderer
 * @param source - The English page
 * @param translation - The translated page
 * @returns One message per problem; empty when the translation is safe to write
 */
export function validateTranslation(
  md: MarkdownRenderer,
  source: PageParts,
  translation: PageParts,
): string[] {
  const problems = validateFrontmatter(
    source.frontmatter,
    translation.frontmatter,
  );
  const english = readPageStructure(md, source.body);

  try {
    problems.push(
      ...bodyProblems(english, readPageStructure(md, translation.body)),
    );
  } catch (error) {
    problems.push(`the Markdown doesn't parse: ${String(error)}`);
  }

  if (hasText(source.body) && source.body === translation.body) {
    problems.push("the body is still in English");
  }

  return problems;
}

/**
 * @param english - The English body's structure
 * @param translated - The translation's
 * @returns One message per problem
 */
function bodyProblems(
  english: PageStructure,
  translated: PageStructure,
): string[] {
  const problems = [
    ...compareInOrder(
      "headings",
      english.headings.map(({ level }) => level),
      translated.headings.map(({ level }) => level),
    ),
    ...compareInOrder("blocks", english.blocks, translated.blocks),
    ...compareInOrder("code blocks", english.codeBlocks, translated.codeBlocks),
    ...compareAsSet("inline code", english.inlineCode, translated.inlineCode),
    ...compareAsSet(
      "link targets",
      english.linkTargets,
      translated.linkTargets,
    ),
    ...compareAsSet("tags", english.tags, translated.tags),
    ...compareAsSet("comments", english.comments, translated.comments),
    ...compareAsSet("expressions", english.expressions, translated.expressions),
  ];

  if (translated.strayBold.length > english.strayBold.length) {
    const near = translated.strayBold.map((text) => `"${text}"`).join(", ");

    problems.push(
      `bold markers show as text near ${near}: a closing ** right after punctuation and right before a letter doesn't close, so move the punctuation outside the bold`,
    );
  }

  // The sets name what is wrong; the order only matters once they match.
  return problems.length > 0
    ? problems
    : compareInOrder(
        "order of links, code, tags and text",
        english.order,
        translated.order,
      );
}

/**
 * @param body - A page body
 * @returns Whether it has anything to translate. A partial made only of
 *   includes doesn't.
 */
function hasText(body: string): boolean {
  return body.replaceAll(/<!--[\s\S]*?-->/g, "").trim() !== "";
}
