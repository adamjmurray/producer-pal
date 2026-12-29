// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { useData } from "vitepress";
import { computed, onMounted, ref, type ComputedRef } from "vue";
import { type LanguageSuggestion } from "../localization/language-suggestions.ts";

const DISMISSED_KEY = "producer-pal-language-suggestion-dismissed";

/**
 * Pick the translation to suggest to this visitor, from their browser's
 * languages.
 * @returns The suggestion, and a function that closes it for good. There is no
 *   suggestion until the page has mounted, so it is never in the built HTML.
 */
export function useLanguageSuggestion(): {
  suggestion: ComputedRef<LanguageSuggestion | undefined>;
  dismiss: () => void;
} {
  const { page, lang } = useData();
  const isOpen = ref(false);

  onMounted(() => {
    isOpen.value = !wasDismissed();
  });

  const suggestion = computed(() => {
    // Set in transformPageData, only for pages that suggest their translations.
    const { languageSuggestions = [] } = page.value as {
      languageSuggestions?: LanguageSuggestion[];
    };

    return isOpen.value
      ? pickSuggestion(languageSuggestions, lang.value, visitorLanguages())
      : undefined;
  });

  const dismiss = (): void => {
    isOpen.value = false;
    rememberDismissed();
  };

  return { suggestion, dismiss };
}

/**
 * @returns The browser's languages, most wanted first. Empty if it won't say.
 */
function visitorLanguages(): readonly string[] {
  // Some browsers and privacy tools leave these out.
  const { languages, language } = navigator as Partial<Navigator>;

  if (languages != null && languages.length > 0) {
    return languages;
  }

  return language ? [language] : [];
}

/**
 * @param suggestions - The page's translations
 * @param pageLang - The language of the page itself
 * @param preferred - The visitor's languages, most wanted first
 * @returns The translation they want most, or none if they'd rather have the
 *   page as it is
 */
function pickSuggestion(
  suggestions: LanguageSuggestion[],
  pageLang: string,
  preferred: readonly string[],
): LanguageSuggestion | undefined {
  for (const wanted of preferred.map(primarySubtag)) {
    if (wanted === primarySubtag(pageLang)) {
      return undefined;
    }

    const match = suggestions.find(
      ({ lang }) => primarySubtag(lang) === wanted,
    );

    if (match != null) {
      return match;
    }
  }

  return undefined;
}

/**
 * @param tag - Language tag, like `de-AT`
 * @returns The language without its region, like `de`
 */
function primarySubtag(tag: string): string {
  return tag.toLowerCase().split("-")[0] ?? "";
}

/**
 * @returns Whether the visitor closed the suggestion before
 */
function wasDismissed(): boolean {
  try {
    return localStorage.getItem(DISMISSED_KEY) != null;
  } catch {
    // Storage can be blocked. Then the suggestion shows again.
    return false;
  }
}

/** Remember that the visitor closed the suggestion. */
function rememberDismissed(): void {
  try {
    // Store only this flag, only on a click on close, and send nothing to other sites. That keeps us clear of a cookie banner.
    localStorage.setItem(DISMISSED_KEY, "1");
  } catch {
    // Storage can be blocked. Then the suggestion shows again next time.
  }
}
