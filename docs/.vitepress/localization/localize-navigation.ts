// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { type LocaleStrings } from "./locale-strings.ts";
import { localizeHref } from "./localized-pages.ts";

interface NavigationItem {
  text?: string;
  link?: string;
  items?: NavigationItem[];
}

/**
 * Translate nav or sidebar entries. An entry whose page isn't translated links
 * to the English page and is marked "(EN)".
 * @param docsDir - The `docs/` folder
 * @param locale - Locale key
 * @param strings - The language's strings
 * @param items - The English entries
 * @returns Entries for that language
 */
export function localizeNavigation<T extends NavigationItem>(
  docsDir: string,
  locale: string,
  strings: LocaleStrings,
  items: T[],
): T[] {
  return items.map((item) => {
    const localized = { ...item };
    const label = item.text ?? "";
    let text = strings.navLabels[label] ?? label;

    if (item.link != null) {
      localized.link = localizeHref(docsDir, locale, item.link);

      if (item.link.startsWith("/") && localized.link === item.link) {
        // The theme renders labels as HTML.
        text += ` <span class="english-only" title="${strings.englishOnly}">(EN)</span>`;
      }
    }

    if (item.items != null) {
      localized.items = localizeNavigation(
        docsDir,
        locale,
        strings,
        item.items,
      );
    }

    localized.text = text;

    return localized;
  });
}
