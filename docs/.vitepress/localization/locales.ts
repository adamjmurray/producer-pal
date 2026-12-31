// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { GERMAN } from "./de/strings.ts";
import { SPANISH } from "./es/strings.ts";
import { FRENCH } from "./fr/strings.ts";
import { ITALIAN } from "./it/strings.ts";
import { JAPANESE } from "./ja/strings.ts";
import { type LocaleIdentity, type LocaleStrings } from "./locale-strings.ts";

/** VitePress's key for the language served from the site root. */
export const ROOT_LOCALE = "root";

export const ENGLISH: LocaleIdentity = {
  label: "English",
  lang: "en",
  ogLocale: "en_US",
  languageLabel: "Language",
  extraMenuLabel: "More options",
};

/** Every translated language, by its folder in `docs/` and its URL prefix. */
export const TRANSLATED_LOCALES: Record<string, LocaleStrings> = {
  de: GERMAN,
  es: SPANISH,
  fr: FRENCH,
  it: ITALIAN,
  ja: JAPANESE,
};
