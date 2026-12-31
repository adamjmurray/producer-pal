// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { type DefaultTheme } from "vitepress";

/** What every language needs, English included. */
export interface LocaleIdentity {
  /** The language's own name, shown in the picker. */
  label: string;
  /** Used for `<html lang>` and hreflang. */
  lang: string;
  /** Used for og:locale. */
  ogLocale: string;
  /** Heading of the language list: the word "Language". */
  languageLabel: string;
  /** What a screen reader calls the "..." menu. */
  extraMenuLabel: string;
}

/**
 * The homepage animation's text. Each prompt is split into the lines it is
 * shown on: at most two, each up to 56 Latin or 33 Japanese characters.
 */
export interface HeroAnimationStrings {
  /** What a screen reader says for the whole animation. */
  label: string;
  mixPrompt: string[];
  copyPrompt: string[];
  serumPrompt: string[];
  /** Four prompts, typed one after another. */
  writePrompts: string[][];
}

/** The text of a translated site that isn't part of any page. */
export interface LocaleStrings extends LocaleIdentity {
  /** Social title for pages with no title of their own; also the social image's alt text. */
  siteTitle: string;
  /** Browser title of every page; `:title` is the page's own title. */
  titleTemplate: string;
  /** Meta description for pages with none of their own. */
  description: string;
  /** The keywords meta tag. */
  keywords: string;
  heroAnimation: HeroAnimationStrings;
  /** Homepage note that you can chat in this language. Shown in no English page. */
  languageNote: string;
  /** Link on the English homepage to this language's homepage, for visitors whose browser prefers it. */
  languageSuggestion: string;
  /** What a screen reader calls the button that closes that line. */
  closeLanguageSuggestion: string;
  /** Note at the end of every page that it's machine-translated. */
  translationNote: string;
  /** Link text after that note, inviting the reader to help improve the page. */
  translationNoteLink: string;
  /**
   * Link to edit the page on GitHub. Keep it the same as in the glossary, which
   * the help page takes it from.
   */
  editPage: string;
  /** Tooltip on the "EN" badge, which screen readers say instead of "EN". */
  englishOnly: string;
  downloadMarkdown: string;
  /** What a screen reader calls a video's play button; `:title` is the video's own title. */
  playVideo: string;
  /** Nav and sidebar labels by English label. One missing here stays English. */
  navLabels: Record<string, string>;
  /** VitePress's own labels, and the footer. */
  theme: Partial<DefaultTheme.Config>;
  search: DefaultTheme.LocalSearchOptions["translations"];
}
