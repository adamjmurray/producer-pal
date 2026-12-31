// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { type PageVersion } from "./localized-pages.ts";
import { ROOT_LOCALE, TRANSLATED_LOCALES } from "./locales.ts";

/** An offer, in one language, to read the page in that language. */
export interface LanguageSuggestion {
  lang: string;
  /** Root-absolute URL path of the translated page. */
  url: string;
  text: string;
  closeLabel: string;
}

/**
 * Collect what a page needs to suggest its translations. Only the English
 * homepage does.
 * @param locale - The page's locale key
 * @param page - Page, like `guide/chat-ui` or `index`
 * @param versions - The languages the page exists in
 * @returns One suggestion per translation, or nothing for any other page
 */
export function languageSuggestions(
  locale: string,
  page: string,
  versions: PageVersion[],
): LanguageSuggestion[] | undefined {
  if (locale !== ROOT_LOCALE || page !== "index") {
    return undefined;
  }

  return versions.flatMap((version) => {
    const strings = TRANSLATED_LOCALES[version.locale];

    return strings == null
      ? []
      : {
          lang: version.lang,
          url: version.url,
          text: strings.languageSuggestion,
          closeLabel: strings.closeLanguageSuggestion,
        };
  });
}
