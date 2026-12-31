// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { ENGLISH } from "./locales.ts";
import { isRedirectStub } from "./localized-pages.ts";

interface SitemapItem {
  /** URL path without the leading slash; a homepage is empty or ends in one. */
  url: string;
  /** Every language's version of the page, when there are several. */
  links?: { url: string; lang: string }[];
}

/**
 * Drop redirect stubs from the sitemap, so crawlers index the destination, and
 * name English as each translated page's default.
 * @param docsDir - The `docs/` folder
 * @param items - VitePress's sitemap entries
 * @returns The entries to publish
 */
export function localizeSitemap<T extends SitemapItem>(
  docsDir: string,
  items: T[],
): T[] {
  const isPage = ({ url }: { url: string }): boolean =>
    !isRedirectStub(docsDir, `${url.replace(/(^|\/)$/, "$1index")}.md`);

  return items.filter(isPage).map((item) => {
    const links = item.links?.filter(isPage) ?? [];

    if (links.length < 2) {
      return { ...item, links: [] };
    }

    const english = links.find(({ lang }) => lang === ENGLISH.lang);

    return {
      ...item,
      links:
        english == null
          ? links
          : [...links, { lang: "x-default", url: english.url }],
    };
  });
}
