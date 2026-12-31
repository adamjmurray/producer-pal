// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import path from "node:path";
import {
  type DefaultTheme,
  defineConfig,
  type LocaleSpecificConfig,
} from "vitepress";
import { VERSION } from "../../src/shared/config.ts";
import { languageSuggestions } from "./localization/language-suggestions.ts";
import { languageTags } from "./localization/language-tags.ts";
import {
  localizeFrontmatterLinks,
  localizeLinks,
} from "./localization/localize-links.ts";
import { localizeSitemap } from "./localization/localize-sitemap.ts";
import { splitSearchWords } from "./localization/split-search-words.ts";
import { localizeNavigation } from "./localization/localize-navigation.ts";
import { type HeroAnimationStrings } from "./localization/locale-strings.ts";
import {
  ENGLISH,
  ROOT_LOCALE,
  TRANSLATED_LOCALES,
} from "./localization/locales.ts";
import {
  localizeHref,
  pageUrl,
  pageVersions,
  parsePagePath,
} from "./localization/localized-pages.ts";
import { movedAnchorsScript } from "./moved-anchors.ts";
import { NAV, SIDEBAR } from "./navigation.ts";

/** The default theme's settings plus the ones our own components read. */
interface ThemeConfig extends DefaultTheme.Config {
  languageLabel?: string;
  extraMenuLabel?: string;
  languageNote?: string;
  translationNote?: string;
  translationNoteLink?: string;
  translationHelpUrl?: string;
  downloadMarkdown?: string;
  playVideo?: string;
}

const DOCS_DIR = path.join(import.meta.dirname, "..");

const SITE_URL = "https://producer-pal.org";
// Pull requests go to `dev`
const EDIT_URL =
  "https://github.com/adamjmurray/producer-pal/edit/dev/docs/:path";
const SITE_TITLE = "Producer Pal — Ableton MCP for AI music production";
const SITE_DESCRIPTION =
  "The most actively developed Ableton MCP server — AI for Ableton Live, updated for the latest Live features. Works with Claude, Gemini, ChatGPT, and local models.";
const SITE_KEYWORDS =
  "Ableton MCP, AI for Ableton, Ableton Live MCP, Ableton AI, AI music production, Max for Live MCP server, Claude Ableton, Gemini Ableton, ChatGPT Ableton, Ableton REST API, Ableton Live REST API, Ableton HTTP API, Ableton Live API, Agent Skills, Claude Skills, Codex Skills, Gemini Skills, Coding Agent Skills, Ableton Live Agent Skill, SKILL.md";
const SOCIAL_IMAGE = `${SITE_URL}/producer-pal-social-card.png`;

// https://vitepress.dev/reference/site-config
export default defineConfig<ThemeConfig>({
  title: "Producer Pal",
  titleTemplate: ":title | Producer Pal — Ableton MCP for AI music production",
  description: SITE_DESCRIPTION,

  locales: {
    [ROOT_LOCALE]: { label: ENGLISH.label, lang: ENGLISH.lang },
    ...translatedLocales(),
  },

  markdown: { config: (md) => localizeLinks(md, DOCS_DIR) },

  vite: {
    resolve: {
      alias: [
        {
          // Language pickers that list only where the page exists, and
          // mark the current language
          find: /^\.\/(VPNavBarExtra|VPNavBarTranslations|VPNavScreenTranslations)\.vue$/,
          replacement: path.join(import.meta.dirname, "theme/nav/$1.vue"),
        },
        {
          // The homepage has no slot after its content
          find: /^\.\/VPHomeContent\.vue$/,
          replacement: path.join(
            import.meta.dirname,
            "theme/VPHomeContent.vue",
          ),
        },
      ],
    },
  },

  // GitHub Pages base URL
  base: "/",

  sitemap: {
    hostname: "https://producer-pal.org",
    transformItems: (items) => localizeSitemap(DOCS_DIR, items),
  },

  cleanUrls: true,

  srcExclude: [
    "_generated/**",
    "**/_partials/**",
    "public/markdown/**",
    // Left behind when docs:translate is killed
    "**/*.draft.md",
  ],

  transformPageData(pageData) {
    const { locale, page } = parsePagePath(pageData.relativePath);
    const versions = pageVersions(DOCS_DIR, page);
    const strings = TRANSLATED_LOCALES[locale];

    // VitePress shares one parsed frontmatter between pages with the same text.
    pageData.frontmatter = structuredClone(pageData.frontmatter);
    pageData.frontmatter.head ??= [];
    const head = pageData.frontmatter.head;
    const anchorsScript = movedAnchorsScript(
      pageData.relativePath.replace(/\.md$/, ""),
    );

    if (anchorsScript != null) {
      head.unshift(["script", {}, anchorsScript]);
    }

    const hasMeta = (name: string) =>
      head.some(
        ([tag, attrs]) =>
          tag === "meta" && (attrs?.property ?? attrs?.name) === name,
      );

    // Respect a page's own canonical (redirect stubs point at their
    // replacement); two canonicals would make search engines ignore both.
    const ownCanonical = head.find(
      ([tag, attrs]) => tag === "link" && attrs?.rel === "canonical",
    )?.[1]?.href;
    const canonical = ownCanonical ?? SITE_URL + pageUrl(locale, page);

    if (ownCanonical == null) {
      head.push(["link", { rel: "canonical", href: canonical }]);
    }

    // Per-page social tags. Without these every page inherits the site-wide
    // values from `head` below, so a shared deep link previews as the
    // homepage. og:url tracks the canonical because that's the URL Facebook
    // and Discord resolve the share to.
    head.push(["meta", { property: "og:url", content: canonical }]);

    if (!hasMeta("og:title")) {
      head.push([
        "meta",
        {
          property: "og:title",
          content: socialTitle(pageData.title, strings?.siteTitle),
        },
      ]);
    }

    if (!hasMeta("og:description")) {
      head.push([
        "meta",
        {
          property: "og:description",
          content:
            pageData.description || strings?.description || SITE_DESCRIPTION,
        },
      ]);
    }

    // On the page, not the locale's own `head`: VitePress mixes up the two when
    // the reader switches language without a page load.
    if (!hasMeta("keywords")) {
      head.push([
        "meta",
        { name: "keywords", content: strings?.keywords ?? SITE_KEYWORDS },
      ]);
    }

    if (!hasMeta("og:image:alt")) {
      head.push([
        "meta",
        {
          property: "og:image:alt",
          content: strings?.siteTitle ?? SITE_TITLE,
        },
      ]);
    }

    head.push(...languageTags(SITE_URL, locale, versions));

    localizeFrontmatterLinks(
      DOCS_DIR,
      pageData.relativePath,
      pageData.frontmatter,
    );
    pageData.frontmatter.version = VERSION;

    // Read by the language picker (theme/use-languages.ts) and the homepage's
    // suggestion (theme/use-language-suggestion.ts) and animation
    // (theme/PromptToMusic.vue). Not in themeConfig, which VitePress writes
    // into every page's HTML, where search engines see it.
    Object.assign(pageData, {
      versions,
      languageSuggestions: languageSuggestions(locale, page, versions),
      heroAnimation: heroAnimation(locale, page),
    });
  },

  head: [
    ["link", { rel: "icon", href: "/producer-pal-logo.svg" }],
    [
      "meta",
      {
        name: "keywords",
        content: SITE_KEYWORDS,
      },
    ],
    // Fallbacks for pages transformPageData doesn't reach (404). Every real
    // page overrides og:title/og:description/og:url with its own.
    ["meta", { property: "og:type", content: "website" }],
    ["meta", { property: "og:site_name", content: "Producer Pal" }],
    ["meta", { property: "og:title", content: SITE_TITLE }],
    ["meta", { property: "og:description", content: SITE_DESCRIPTION }],
    ["meta", { property: "og:url", content: SITE_URL }],
    ["meta", { property: "og:image", content: SOCIAL_IMAGE }],
    ["meta", { property: "og:image:width", content: "1200" }],
    ["meta", { property: "og:image:height", content: "630" }],
    ["meta", { property: "og:image:alt", content: SITE_TITLE }],
    // X reads og:* when the twitter:* equivalents are absent, so twitter:card
    // is the only tag worth duplicating — it picks the large card layout.
    ["meta", { name: "twitter:card", content: "summary_large_image" }],
  ],

  themeConfig: {
    // https://vitepress.dev/reference/default-theme-config
    logo: "/producer-pal-logo.svg",

    nav: NAV,
    sidebar: SIDEBAR,
    languageLabel: ENGLISH.languageLabel,
    extraMenuLabel: ENGLISH.extraMenuLabel,

    socialLinks: [
      { icon: "discord", link: "https://discord.gg/rmU3DSzgwH" },
      { icon: "youtube", link: "https://www.youtube.com/@adammurray-link" },
      { icon: "github", link: "https://github.com/adamjmurray/producer-pal" },
    ],

    search: {
      provider: "local",
      options: {
        miniSearch: { options: { tokenize: splitSearchWords } },
        locales: Object.fromEntries(
          Object.entries(TRANSLATED_LOCALES).map(([locale, { search }]) => [
            locale,
            { translations: search },
          ]),
        ),
      },
    },

    footer: {
      message: "Released under the MIT License.",
      copyright:
        '© <a href="https://adammurray.link">Adam Murray</a> and Producer Pal contributors',
    },
  },
});

/**
 * Build a page's og:title. Social cards get a shorter suffix than the browser
 * title, since preview cards truncate around 60 characters.
 * @param title the page's resolved title
 * @param fallback the title for a page with none
 * @returns the title, brand-suffixed unless it already names the brand
 */
function socialTitle(title: string | undefined, fallback = SITE_TITLE): string {
  if (!title) {
    return fallback;
  }

  return title.includes("Producer Pal") ? title : `${title} — Producer Pal`;
}

/**
 * Pick the text of the homepage animation, which holds its own English.
 * @param locale the page's locale key
 * @param page page, like `guide/chat-ui` or `index`
 * @returns the text, or nothing for an English page or any but the homepage
 */
function heroAnimation(
  locale: string,
  page: string,
): HeroAnimationStrings | undefined {
  return page === "index"
    ? TRANSLATED_LOCALES[locale]?.heroAnimation
    : undefined;
}

/**
 * Build the VitePress settings for every translated language.
 * @returns settings by locale key
 */
function translatedLocales(): Record<
  string,
  LocaleSpecificConfig<ThemeConfig> & { label: string }
> {
  return Object.fromEntries(
    Object.entries(TRANSLATED_LOCALES).map(([locale, strings]) => [
      locale,
      {
        label: strings.label,
        lang: strings.lang,
        titleTemplate: strings.titleTemplate,
        description: strings.description,
        themeConfig: {
          ...strings.theme,
          nav: localizeNavigation(DOCS_DIR, locale, strings, NAV),
          sidebar: localizeNavigation(DOCS_DIR, locale, strings, SIDEBAR),
          languageLabel: strings.languageLabel,
          extraMenuLabel: strings.extraMenuLabel,
          languageNote: strings.languageNote,
          translationNote: strings.translationNote,
          translationNoteLink: strings.translationNoteLink,
          translationHelpUrl: localizeHref(
            DOCS_DIR,
            locale,
            "/support/translations",
          ),
          editLink: { pattern: EDIT_URL, text: strings.editPage },
          downloadMarkdown: strings.downloadMarkdown,
          playVideo: strings.playVideo,
        },
      },
    ]),
  );
}
