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
 * Split a partial, which has no frontmatter in English. Its translation has
 * one, holding only the `sourceHash`. VitePress drops it on include.
 * @param source - The partial
 * @returns Its parts
 */
export function splitFragment(source: string): PageParts {
  return source.startsWith("---\n")
    ? splitPage(source)
    : { frontmatter: "", body: source.trim() };
}

/**
 * Put a page back together.
 * @param parts - Frontmatter and body
 * @param sourceHash - Hash to record in the frontmatter, for a translated page
 * @returns The Markdown page, with no frontmatter block when there is nothing
 *   to put in it
 */
export function joinPage(parts: PageParts, sourceHash?: string): string {
  const lines = [
    parts.frontmatter,
    sourceHash == null ? "" : `sourceHash: "${sourceHash}"`,
  ].filter((line) => line !== "");

  return lines.length === 0
    ? `${parts.body}\n`
    : `---\n${lines.join("\n")}\n---\n\n${parts.body}\n`;
}
