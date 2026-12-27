// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { createHash } from "node:crypto";
import { parse } from "yaml";

/**
 * Hash everything a translation is made from, so a page is translated again
 * only when one of those inputs changes.
 * @param inputs - The English page, glossaries, keywords and instructions
 * @returns A short hex hash
 */
export function computeSourceHash(inputs: string[]): string {
  return createHash("sha256")
    .update(JSON.stringify(inputs))
    .digest("hex")
    .slice(0, 16);
}

/**
 * Read the hash a translated page was made from.
 * @param translated - The translated page
 * @returns Its `sourceHash`, or undefined when it has none
 */
export function readSourceHash(translated: string): string | undefined {
  const frontmatter = /^---\n([\S\s]*?)\n---/.exec(translated)?.[1] ?? "";
  const { sourceHash } = (parse(frontmatter) ?? {}) as { sourceHash?: unknown };

  return typeof sourceHash === "string" ? sourceHash : undefined;
}
