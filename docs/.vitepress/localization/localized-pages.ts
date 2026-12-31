// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { type HeadConfig } from "vitepress";
import { parse } from "yaml";
import { ENGLISH, ROOT_LOCALE, TRANSLATED_LOCALES } from "./locales.ts";

/** One language's version of a page. */
export interface PageVersion {
  /** Locale key: `root` for English. */
  locale: string;
  label: string;
  lang: string;
  ogLocale: string;
  /** Root-absolute URL path. */
  url: string;
}

/**
 * Split a page's source path into its language and the page it is there.
 * @param relativePath - Path under `docs/`, like `de/guide/chat-ui.md`
 * @returns The locale key and the page (`guide/chat-ui`), the same for every
 *   language
 */
export function parsePagePath(relativePath: string): {
  locale: string;
  page: string;
} {
  const page = relativePath.replace(/\.md$/, "");
  const [folder = "", ...rest] = page.split("/");

  return Object.hasOwn(TRANSLATED_LOCALES, folder)
    ? { locale: folder, page: rest.join("/") }
    : { locale: ROOT_LOCALE, page };
}

/**
 * @param locale - Locale key
 * @param page - Page, like `guide/chat-ui` or `index`
 * @returns The page's source path under `docs/`
 */
export function pageFile(locale: string, page: string): string {
  return locale === ROOT_LOCALE ? `${page}.md` : `${locale}/${page}.md`;
}

/**
 * @param locale - Locale key
 * @param page - Page, like `guide/chat-ui` or `index`
 * @returns Its URL path. A homepage ends in a slash, since that is where the
 *   host redirects `/de`.
 */
export function pageUrl(locale: string, page: string): string {
  const prefix = locale === ROOT_LOCALE ? "/" : `/${locale}/`;

  return page === "index" ? prefix : `${prefix}${page}`;
}

/**
 * List the languages a page exists in, English first. The files decide: a page
 * with no file under a language's folder isn't translated. Redirect stubs don't
 * count, since search engines should only see where they lead.
 * @param docsDir - The `docs/` folder
 * @param page - Page, like `guide/chat-ui` or `index`
 * @returns One entry per existing version
 */
export function pageVersions(docsDir: string, page: string): PageVersion[] {
  return Object.entries({ [ROOT_LOCALE]: ENGLISH, ...TRANSLATED_LOCALES })
    .filter(([locale]) => {
      const file = pageFile(locale, page);

      return (
        existsSync(path.join(docsDir, file)) && !isRedirectStub(docsDir, file)
      );
    })
    .map(([locale, { label, lang, ogLocale }]) => ({
      locale,
      label,
      lang,
      ogLocale,
      url: pageUrl(locale, page),
    }));
}

/**
 * @param docsDir - The `docs/` folder
 * @param file - A page's source path under `docs/`
 * @returns Whether the page only redirects, with a refresh meta tag
 */
export function isRedirectStub(docsDir: string, file: string): boolean {
  const source = readFileSync(path.join(docsDir, file), "utf8");
  const frontmatter = /^---\r?\n([\S\s]*?)\n---/.exec(source)?.[1] ?? "";

  const { head = [] } = (parse(frontmatter) ?? {}) as { head?: HeadConfig[] };

  return head.some(
    ([tag, attrs]) => tag === "meta" && attrs["http-equiv"] === "refresh",
  );
}

/**
 * Point an internal link at the reader's language when that page exists, and at
 * English otherwise.
 * @param docsDir - The `docs/` folder
 * @param locale - The language of the page holding the link
 * @param href - The link as the English page has it
 * @param fromPage - The page holding the link, which a relative link starts from
 * @returns The link to use
 */
export function localizeHref(
  docsDir: string,
  locale: string,
  href: string,
  fromPage = "index",
): string {
  // External, mailto and same-page links
  if (/^(?:[a-z][a-z\d+.-]*:|\/\/|#)/i.test(href) || locale === ROOT_LOCALE) {
    return href;
  }

  const target = new URL(href, `http://localhost/${fromPage}`);
  const page = pathToPage(target.pathname);
  const translated = existsSync(path.join(docsDir, pageFile(locale, page)));

  return (
    (translated ? pageUrl(locale, page) : target.pathname) +
    target.search +
    target.hash
  );
}

/**
 * @param docsDir - The `docs/` folder
 * @param locale - The language of the page holding the link
 * @param href - A link from `localizeHref`
 * @returns Whether it takes a reader of another language to an English page.
 *   Not true of a download, which is no page.
 */
export function opensEnglishPage(
  docsDir: string,
  locale: string,
  href: string,
): boolean {
  if (locale === ROOT_LOCALE || !/^\/(?!\/)/.test(href)) {
    return false;
  }

  const page = pathToPage(new URL(href, "http://localhost").pathname);

  return (
    parsePagePath(page).locale === ROOT_LOCALE &&
    existsSync(path.join(docsDir, pageFile(ROOT_LOCALE, page)))
  );
}

/**
 * @param pathname - URL path, like `/guide/chat-ui` or `/`
 * @returns The page there, like `guide/chat-ui` or `index`
 */
function pathToPage(pathname: string): string {
  return (
    pathname.replace(/^\//, "").replace(/\/$|\.(?:md|html)$/, "") || "index"
  );
}
