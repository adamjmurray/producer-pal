// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { readFileSync } from "node:fs";
import path from "node:path";

/** Built on every docs build and never committed, so there is nothing to translate. */
const GENERATED = /^_generated\//;

/**
 * List the partials a set of pages pull in with `<!--@include: ...-->`,
 * directly or through another partial.
 * @param docsDir - The `docs/` folder
 * @param pages - English pages, like `guide/chat-ui` or `index`
 * @returns Partials like `_partials/save-device`, each after the partials it
 *   includes, so they can be translated in this order
 */
export function findIncludedPartials(
  docsDir: string,
  pages: string[],
): string[] {
  const seen = new Set<string>();
  const ordered: string[] = [];

  const visit = (name: string): void => {
    const file = path.join(docsDir, `${name}.md`);

    for (const target of includeTargets(readFileSync(file, "utf8"))) {
      const from = target.startsWith("@") ? docsDir : path.dirname(file);
      const partial = path
        .relative(docsDir, path.resolve(from, target.replace(/^@\/?/, "")))
        .replaceAll(path.sep, "/");

      if (
        !partial.endsWith(".md") ||
        partial.startsWith("../") ||
        GENERATED.test(partial) ||
        seen.has(partial)
      ) {
        continue;
      }

      seen.add(partial);
      visit(partial.replace(/\.md$/, ""));
      ordered.push(partial.replace(/\.md$/, ""));
    }
  };

  for (const page of pages) {
    visit(page);
  }

  return ordered;
}

/**
 * @param body - Markdown
 * @returns The file each `<!--@include: ...-->` names, as written
 */
export function includeTargets(body: string): string[] {
  // An include can end in #region or {lines}
  return [
    ...body.matchAll(/<!--\s*@include:\s*([^\s#{]+?)(?:[#{].*?)?\s*-->/g),
  ].map(([, file = ""]) => file);
}
