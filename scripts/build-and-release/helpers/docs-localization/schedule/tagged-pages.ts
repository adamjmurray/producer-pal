// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { globSync, readFileSync } from "node:fs";
import path from "node:path";
import { parse } from "yaml";
import {
  pageFile,
  parsePagePath,
} from "../../../../../docs/.vitepress/localization/localized-pages.ts";
import { ROOT_LOCALE } from "../../../../../docs/.vitepress/localization/locales.ts";

/** Folders in `docs/` that hold no pages of their own. */
const NOT_PAGES = /^(?:\.vitepress|_generated|_partials|public)\//;

/**
 * List the English pages with `translate: true` in their frontmatter.
 * @param docsDir - The `docs/` folder
 * @returns Pages, like `guide/chat-ui` or `index`
 */
export function findTaggedPages(docsDir: string): string[] {
  return globSync("**/*.md", { cwd: docsDir })
    .map((file) => file.replaceAll(path.sep, "/"))
    .filter((file) => !NOT_PAGES.test(file))
    .map((file) => parsePagePath(file))
    .filter(
      ({ locale, page }) => locale === ROOT_LOCALE && isTagged(docsDir, page),
    )
    .map(({ page }) => page)
    .toSorted((a, b) => a.localeCompare(b));
}

/**
 * @param docsDir - The `docs/` folder
 * @param page - An English page
 * @returns Whether it's tagged for translation
 */
function isTagged(docsDir: string, page: string): boolean {
  const source = readFileSync(
    path.join(docsDir, pageFile(ROOT_LOCALE, page)),
    "utf8",
  );
  const frontmatter = /^---\n([\S\s]*?)\n---/.exec(source)?.[1] ?? "";

  return (
    (parse(frontmatter) as { translate?: unknown } | null)?.translate === true
  );
}
