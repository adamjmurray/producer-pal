// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

/** A page's frontmatter (YAML, without the `---` lines) and body. */
export interface PageParts {
  frontmatter: string;
  body: string;
}

/** Frontmatter keys that steer translation and never reach the model. */
const TRANSLATION_KEYS = /^(?:translate|sourceHash):.*(?:\n|$)/gm;

/**
 * Split a Markdown page into frontmatter and body.
 * @param source - The page
 * @returns Its parts, without the `translate` and `sourceHash` keys
 * @throws Error when the page has no frontmatter
 */
export function splitPage(source: string): PageParts {
  const match = /^---\n([\S\s]*?)\n---(?:\n|$)([\S\s]*)$/.exec(source);

  if (match == null) {
    throw new Error("the page has no frontmatter");
  }

  const [, frontmatter = "", body = ""] = match;

  return {
    frontmatter: frontmatter.replaceAll(TRANSLATION_KEYS, "").trimEnd(),
    body: body.trim(),
  };
}

/**
 * Put a page back together.
 * @param parts - Frontmatter and body
 * @param sourceHash - Hash to record in the frontmatter, for a translated page
 * @returns The Markdown page
 */
export function joinPage(parts: PageParts, sourceHash?: string): string {
  const hashLine = sourceHash == null ? "" : `sourceHash: "${sourceHash}"\n`;

  return `---\n${parts.frontmatter}\n${hashLine}---\n\n${parts.body}\n`;
}
