// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { useData } from "vitepress";
import { computed, type ComputedRef } from "vue";
import { type PageVersion } from "../localization/localized-pages.ts";

interface PageLanguage {
  /** The language's own name. */
  label: string;
  /** Short code, such as `DE`. */
  code: string;
  lang: string;
  link: string;
  isCurrent: boolean;
}

/**
 * List the languages the page exists in, its own included. VitePress's own
 * composable offers every language on every page, and so links to pages that
 * don't exist.
 * @returns The languages, and the current one. The list is empty, and there is
 *   no current one, when the page has no translation.
 */
export function useLanguages(): {
  languages: ComputedRef<PageLanguage[]>;
  current: ComputedRef<PageLanguage | undefined>;
} {
  const { localeIndex, page, hash } = useData();

  const languages = computed(() => {
    // Set in transformPageData; the 404 page has none.
    const { versions = [] } = page.value as { versions?: PageVersion[] };
    const isElsewhere = versions.some((v) => v.locale !== localeIndex.value);

    return (isElsewhere ? versions : []).map(
      ({ locale, label, lang, url }) => ({
        label,
        code: lang.toUpperCase(),
        lang,
        link: url + hash.value,
        isCurrent: locale === localeIndex.value,
      }),
    );
  });

  const current = computed(() =>
    languages.value.find(({ isCurrent }) => isCurrent),
  );

  return { languages, current };
}
