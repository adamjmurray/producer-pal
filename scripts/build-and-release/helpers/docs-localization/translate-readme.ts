// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import path from "node:path";
import { localizeHref } from "../../../../docs/.vitepress/localization/localized-pages.ts";
import {
  ENGLISH,
  ROOT_LOCALE,
  TRANSLATED_LOCALES,
} from "../../../../docs/.vitepress/localization/locales.ts";
import { type PageParts } from "./split-page.ts";
import { type TranslatePageOptions, translateUnit } from "./translate-page.ts";

/** What the script calls the README, where a page name goes. */
export const README_PAGE = "README";

/** Folder the translated READMEs go in, under the project root. */
const README_DIR = "readme";

const SITE = "https://producer-pal.org";

/** The list of languages, which is made per file and never translated. */
const LANGUAGES = /<!-- languages -->[\S\s]*?<!-- \/languages -->/;
const LANGUAGES_SLOT = "<!-- languages --><!-- /languages -->";

/** GitHub shows frontmatter as a table, so the hash goes in a comment. */
const SOURCE_HASH = /\n*<!-- sourceHash: (\w+) -->\s*$/;

/**
 * Translate the GitHub README into one language, unless the committed
 * translation is already current.
 * @param locale - Locale key
 * @param projectRoot - The repository root
 * @param options - Docs folder, renderer, and how to reach the model
 * @returns The file written, or null when it was current
 * @throws Error listing every problem when the reply isn't safe to write
 */
export function translateReadme(
  locale: string,
  projectRoot: string,
  options: TranslatePageOptions,
): Promise<string | null> {
  const languages = readmeLanguageLinks(locale);

  return translateUnit(
    {
      locale,
      englishFile: path.join(projectRoot, "README.md"),
      outputFile: path.join(projectRoot, README_DIR, `README.${locale}.md`),
      split: splitReadme,
      readHash: (translated) => SOURCE_HASH.exec(translated)?.[1],
      finish: (_source, translation, hash) =>
        `${localizeReadme(translation.body, locale, options.docsDir).replace(
          LANGUAGES,
          languages,
        )}\n\n<!-- sourceHash: ${hash} -->\n`,
      hashExtras: [languages],
    },
    options,
  );
}

/**
 * Build the list of languages at the top of a README: the README's own language
 * in bold, and a link to each of the others.
 * @param current - Locale key of the README the list goes in
 * @returns The list, between the comments that mark it
 */
export function readmeLanguageLinks(current: string): string {
  const toRoot = current === ROOT_LOCALE ? "./" : "../";
  const toTranslations = current === ROOT_LOCALE ? `./${README_DIR}/` : "./";

  const links = Object.entries({
    [ROOT_LOCALE]: ENGLISH,
    ...TRANSLATED_LOCALES,
  }).map(([locale, { label }]) => {
    if (locale === current) {
      return `<b>${label}</b>`;
    }

    const file =
      locale === ROOT_LOCALE
        ? `${toRoot}README.md`
        : `${toTranslations}README.${locale}.md`;

    return `<a href="${file}">${label}</a>`;
  });

  return `<!-- languages -->\n<p align="center">${links.join(" · ")}</p>\n<!-- /languages -->`;
}

/**
 * Point a translated README's links at the right places: files in the
 * repository from one folder down, and website pages in the reader's language
 * where they exist.
 * @param body - The translated README, with the English README's links
 * @param locale - Locale key
 * @param docsDir - The `docs/` folder
 * @returns The README with its links changed
 */
export function localizeReadme(
  body: string,
  locale: string,
  docsDir: string,
): string {
  return body
    .replaceAll(/(\]\(|(?:src|href)=")\.\//g, "$1../")
    .replaceAll(
      new RegExp(String.raw`${SITE}(/[^\s)"<]*)?(?=[\s)"<])`, "g"),
      (_url, sitePath: string | undefined) =>
        SITE + localizeHref(docsDir, locale, sitePath ?? "/"),
    );
}

/**
 * Split a README for the model: no frontmatter, and nothing the script makes.
 * @param text - The English README, or a committed translation
 * @returns Its parts
 */
function splitReadme(text: string): PageParts {
  return {
    frontmatter: "",
    body: text
      .replace(SOURCE_HASH, "")
      .replace(LANGUAGES, LANGUAGES_SLOT)
      .trim(),
  };
}
