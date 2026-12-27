// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { parse } from "yaml";
import { compareAsSet } from "./compare-items.ts";

/** The only keys whose text may change. Everything else must stay the same. */
const TRANSLATED_KEYS = new Set([
  "title",
  "description",
  "text",
  "tagline",
  "details",
  "linkText",
  "alt",
]);

/** `head` meta tags whose `content` is for a reader, by name or property. */
const TRANSLATED_META = new Set([
  "description",
  "keywords",
  "og:title",
  "og:description",
  "og:image:alt",
  "twitter:title",
  "twitter:description",
  "twitter:image:alt",
]);

/**
 * Check that a translation changed only the frontmatter text a reader sees.
 * @param english - The English page's frontmatter
 * @param translated - The translation's
 * @returns One message per problem
 */
export function validateFrontmatter(
  english: string,
  translated: string,
): string[] {
  const before = flatten(parse(english));
  let after: Map<string, unknown>;

  try {
    after = flatten(parse(translated));
  } catch (error) {
    return [`the frontmatter is not valid YAML: ${String(error)}`];
  }

  const problems = compareAsSet(
    "frontmatter keys",
    [...before.keys()],
    [...after.keys()],
  );

  for (const [path, value] of before) {
    const now = after.get(path);

    if (!after.has(path)) {
      continue;
    }

    if (!isTranslated(path, value, before)) {
      if (now !== value) {
        problems.push(
          `frontmatter ${path} changed from ${JSON.stringify(value)} to ${JSON.stringify(now)}`,
        );
      }
    } else if (typeof now !== "string" || now.trim() === "") {
      problems.push(
        `frontmatter ${path} must be text, got ${JSON.stringify(now)}`,
      );
    }
  }

  if (
    before.has("description") &&
    before.get("description") === after.get("description")
  ) {
    problems.push("the description is still in English");
  }

  return problems;
}

/**
 * @param path - A value's path, such as `hero.actions.0.link`
 * @param value - The English value
 * @param entries - Every English value by path
 * @returns Whether it is text to translate
 */
function isTranslated(
  path: string,
  value: unknown,
  entries: Map<string, unknown>,
): boolean {
  if (typeof value !== "string" || value.trim() === "") {
    return false;
  }

  const key = path.split(".").at(-1) ?? "";

  if (!path.startsWith("head.")) {
    return TRANSLATED_KEYS.has(key);
  }

  const tag = path.slice(0, -key.length);
  const name = entries.get(`${tag}name`) ?? entries.get(`${tag}property`);

  return key === "content" && TRANSLATED_META.has(String(name));
}

/**
 * @param value - Frontmatter, or a value inside it
 * @param at - The value's path
 * @param entries - Where to record each leaf
 * @returns The leaves by path
 */
function flatten(
  value: unknown,
  at = "",
  entries = new Map<string, unknown>(),
): Map<string, unknown> {
  if (value == null || typeof value !== "object") {
    return entries.set(at, value);
  }

  for (const [key, child] of Object.entries(value)) {
    flatten(child, at === "" ? key : `${at}.${key}`, entries);
  }

  return entries;
}
