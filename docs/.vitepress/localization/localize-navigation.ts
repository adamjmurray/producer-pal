// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { type LocaleStrings } from "./locale-strings.ts";
import { localizeHref, opensEnglishPage } from "./localized-pages.ts";

interface NavigationItem {
  text?: string;
  link?: string;
  items?: NavigationItem[];
}

/**
 * Translate nav or sidebar entries. An entry whose page isn't translated links
 * to the English page and gets an "EN" badge.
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

      if (opensEnglishPage(docsDir, locale, localized.link)) {
        text += englishBadge(strings.englishOnly);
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

/**
 * The theme renders labels as HTML, so the badge is part of the label. The
 * no-break space keeps it on the same line as the label's last word.
 * @param tooltip - What the badge means, which screen readers say in its place
 * @returns The badge's HTML
 */
function englishBadge(tooltip: string): string {
  // The text goes into attributes, so a quote in it must not end them.
  tooltip = tooltip
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;");

  return `<span class="english-only">&nbsp;<span class="english-only-badge" role="img" aria-label="${tooltip}" title="${tooltip}">EN</span></span>`;
}
