// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { type HeadConfig } from "vitepress";
import { ENGLISH, ROOT_LOCALE, TRANSLATED_LOCALES } from "./locales.ts";
import { type PageVersion } from "./localized-pages.ts";

/**
 * Build the head tags that tell search engines and social sites which languages
 * a page comes in.
 * @param siteUrl - The site's origin
 * @param locale - The page's own locale key
 * @param versions - Every version of the page. Its own is missing when it is a
 *   redirect stub.
 * @returns og:locale tags, plus hreflang links when there is a translation
 */
export function languageTags(
  siteUrl: string,
  locale: string,
  versions: PageVersion[],
): HeadConfig[] {
  const { ogLocale } = TRANSLATED_LOCALES[locale] ?? ENGLISH;
  const tags = [localeTag("og:locale", ogLocale)];

  if (
    versions.length < 2 ||
    !versions.some((version) => version.locale === locale)
  ) {
    return tags;
  }

  for (const version of versions) {
    if (version.locale !== locale) {
      tags.push(localeTag("og:locale:alternate", version.ogLocale));
    }
  }

  for (const { lang, url } of versions) {
    tags.push(alternateLink(lang, siteUrl + url));
  }

  const english = versions.find((version) => version.locale === ROOT_LOCALE);

  if (english != null) {
    tags.push(alternateLink("x-default", siteUrl + english.url));
  }

  return tags;
}

/**
 * @param property - Open Graph property
 * @param content - Open Graph locale, such as `de_DE`
 * @returns The meta tag
 */
function localeTag(property: string, content: string): HeadConfig {
  return ["meta", { property, content }];
}

/**
 * @param hreflang - Language code, or `x-default`
 * @param href - Absolute URL
 * @returns The hreflang link tag
 */
function alternateLink(hreflang: string, href: string): HeadConfig {
  return ["link", { rel: "alternate", hreflang, href }];
}
