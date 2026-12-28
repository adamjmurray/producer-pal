// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { existsSync } from "node:fs";
import path from "node:path";
import { type MarkdownRenderer } from "vitepress";
import {
  localizeHref,
  opensEnglishPage,
  parsePagePath,
} from "./localized-pages.ts";

/** A code block token. VitePress puts a snippet's file in `src`. */
type SnippetToken = ReturnType<MarkdownRenderer["parse"]>[number] & {
  src?: string[];
};

/** An `<a>` tag's href, however its other attributes are laid out. */
const ANCHOR_HREF = /(<a\s(?:[^>]*\s)?href=")([^"]*)(?=")/g;

/**
 * Markdown-it plugin that localizes the links in a translated page's body, both
 * Markdown links and `<a>` tags, and the files its snippets show. A link to an
 * English page gets `hreflang="en"`. Works on tokens, so code samples are left
 * alone.
 * @param md - The site's Markdown renderer
 * @param docsDir - The `docs/` folder
 */
export function localizeLinks(md: MarkdownRenderer, docsDir: string): void {
  md.core.ruler.push("localize-links", (state) => {
    const { relativePath = "" } = state.env as { relativePath?: string };
    const { locale, page } = parsePagePath(relativePath);
    const localize = (href: string): string =>
      localizeHref(docsDir, locale, href, page);

    for (const token of state.tokens.flatMap((t) => [
      t,
      ...(t.children ?? []),
    ])) {
      const href = token.type === "link_open" ? token.attrGet("href") : null;

      if (href != null) {
        const url = localize(href);

        token.attrSet("href", url);

        if (opensEnglishPage(docsDir, locale, url)) {
          token.attrSet("hreflang", "en");
        }
      } else if (token.type === "fence") {
        localizeSnippet(token, docsDir, relativePath, page);
      } else if (token.type === "html_block" || token.type === "html_inline") {
        token.content = token.content.replaceAll(
          ANCHOR_HREF,
          (_match, before: string, original: string) => {
            const url = localize(original);

            // The match stops before the closing quote, which ends this too
            return opensEnglishPage(docsDir, locale, url)
              ? `${before}${url}" hreflang="en`
              : before + url;
          },
        );
      }
    }
  });
}

/**
 * Point a relative snippet (`<<< ../a.py`) at the file the English page shows,
 * unless there is one beside the translated page.
 * @param token - A code block token
 * @param docsDir - The `docs/` folder
 * @param relativePath - The translated page's path under `docs/`
 * @param page - The English page, like `guide/chat-ui`
 */
function localizeSnippet(
  token: SnippetToken,
  docsDir: string,
  relativePath: string,
  page: string,
): void {
  const [file] = token.src ?? [];

  if (token.src == null || file == null || existsSync(file)) {
    return;
  }

  const from = path.dirname(path.join(docsDir, relativePath));

  token.src[0] = path.resolve(
    path.dirname(path.join(docsDir, page)),
    path.relative(from, file),
  );
}

/**
 * Localize every `link` in a translated page's frontmatter (hero buttons and
 * feature cards), in place.
 * @param docsDir - The `docs/` folder
 * @param relativePath - The page's path under `docs/`
 * @param value - The frontmatter, or a value inside it
 */
export function localizeFrontmatterLinks(
  docsDir: string,
  relativePath: string,
  value: unknown,
): void {
  if (value == null || typeof value !== "object") {
    return;
  }

  const { locale, page } = parsePagePath(relativePath);
  const record = value as Record<string, unknown>;

  for (const [key, child] of Object.entries(record)) {
    if (key === "link" && typeof child === "string") {
      record[key] = localizeHref(docsDir, locale, child, page);
    } else {
      localizeFrontmatterLinks(docsDir, relativePath, child);
    }
  }
}
