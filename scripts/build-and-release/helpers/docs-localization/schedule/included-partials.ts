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
 * @returns Partials like `_partials/save-device`, in stages: each is in a later
 *   stage than the partials it includes, so a stage can be translated at once
 */
export function findIncludedPartials(
  docsDir: string,
  pages: string[],
): string[][] {
  const stageOf = new Map<string, number>();

  // Returns the first stage that comes after everything `name` includes.
  const visit = (name: string): number => {
    let stage = 0;
    const file = path.join(docsDir, `${name}.md`);

    for (const target of includeTargets(readFileSync(file, "utf8"))) {
      const from = target.startsWith("@") ? docsDir : path.dirname(file);
      const partial = path
        .relative(docsDir, path.resolve(from, target.replace(/^@\/?/, "")))
        .replaceAll(path.sep, "/");

      if (
        !partial.endsWith(".md") ||
        partial.startsWith("../") ||
        GENERATED.test(partial)
      ) {
        continue;
      }

      const included = partial.replace(/\.md$/, "");

      let includedStage = stageOf.get(included);

      if (includedStage == null) {
        // Set before visiting, so partials that include each other don't loop.
        stageOf.set(included, 0);
        includedStage = visit(included);
        stageOf.set(included, includedStage);
      }

      stage = Math.max(stage, includedStage + 1);
    }

    return stage;
  };

  for (const page of pages) {
    visit(page);
  }

  const stages = [...new Set(stageOf.values())].toSorted((a, b) => a - b);

  return stages.map((stage) =>
    [...stageOf.keys()].filter((partial) => stageOf.get(partial) === stage),
  );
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
