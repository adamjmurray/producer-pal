// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { existsSync, readFileSync } from "node:fs";
import { expect, type Page, test } from "@playwright/test";
import {
  ENGLISH,
  TRANSLATED_LOCALES,
} from "../../docs/.vitepress/localization/locales.ts";
import {
  parseSitemap,
  SITE_URL,
  toDistPath,
  TRANSLATED_HOMES,
} from "./docs-test-helpers.ts";

const ENGLISH_HOME = `${SITE_URL}/`;
const GERMAN_HOME = `${SITE_URL}/de/`;

/** An English page in no other language, whichever pages those are by now. */
const UNTRANSLATED_PAGE =
  parseSitemap()
    .map((url) => new URL(url).pathname)
    .find((path) =>
      TRANSLATED_HOMES.every(
        (home) => !path.startsWith(home) && !hasVersion(home, path),
      ),
    ) ?? "";

/** What every test page's language tags should list for the homepage. */
const HOMEPAGES = [
  { ...ENGLISH, url: ENGLISH_HOME },
  ...Object.entries(TRANSLATED_LOCALES).map(([locale, { lang, ogLocale }]) => ({
    lang,
    ogLocale,
    url: `${SITE_URL}/${locale}/`,
  })),
];

const PICKER = ".VPNavBarTranslations";

/** The picker's three shapes, and how to open each. */
const PICKERS = [
  { name: "flyout", width: 1440, picker: PICKER, button: `${PICKER} button` },
  {
    name: "extra menu",
    width: 1200,
    picker: ".VPNavBarExtra",
    button: ".VPNavBarExtra > button",
  },
  {
    name: "mobile screen",
    width: 390,
    picker: ".VPNavScreenTranslations",
    button: ".VPNavBarHamburger",
  },
];

/**
 * @param home a translated homepage's URL path, such as `/de/`
 * @param path an English page's URL path
 * @returns whether the site has the page in that language
 */
function hasVersion(home: string, path: string): boolean {
  return parseSitemap().includes(SITE_URL + home + path.slice(1));
}

/**
 * @param home the translated homepage's URL path, such as `/de/`
 * @param href a link on a page in that language
 * @returns whether the link goes to an English page of the site
 */
function isEnglishPage(home: string, href: string): boolean {
  return (
    href.startsWith("/") &&
    !href.startsWith(home) &&
    parseSitemap().includes(SITE_URL + href.replace(/[#?].*/, ""))
  );
}

/**
 * Read the attributes of every tag that matches.
 * @param html the page's built HTML
 * @param tag regex for the start of the tag
 * @param key attribute that keys the result
 * @param value attribute that holds the value
 * @returns `[key, value]` pairs in document order
 */
function readTags(
  html: string,
  tag: RegExp,
  key: string,
  value: string,
): [string, string][] {
  const read = (source: string, name: string): string =>
    new RegExp(`\\s${name}="([^"]*)"`).exec(source)?.[1] ?? "";

  return (html.match(tag) ?? []).map((source) => [
    read(source, key),
    read(source, value),
  ]);
}

/**
 * Read a built page's language tags.
 * @param url the page's absolute URL
 * @returns its lang, canonical, hreflang and og:locale values
 */
function readLanguageTags(url: string): {
  lang: string | undefined;
  canonicals: string[];
  alternates: [string, string][];
  ogLocales: [string, string][];
} {
  const html = readFileSync(toDistPath(url), "utf-8");

  return {
    lang: /<html lang="([^"]+)"/.exec(html)?.[1],
    canonicals: readTags(
      html,
      /<link rel="canonical"[^>]*>/g,
      "rel",
      "href",
    ).map(([, href]) => href),
    alternates: readTags(
      html,
      /<link rel="alternate"[^>]*>/g,
      "hreflang",
      "href",
    ),
    ogLocales: readTags(
      html,
      /<meta property="og:locale[^>]*>/g,
      "property",
      "content",
    ),
  };
}

test.describe("Language tags", () => {
  test("every homepage lists every language", () => {
    const alternates = [
      ...HOMEPAGES.map(({ lang, url }) => [lang, url]),
      ["x-default", ENGLISH_HOME],
    ];

    for (const { lang, ogLocale, url } of HOMEPAGES) {
      expect(readLanguageTags(url)).toEqual({
        lang,
        canonicals: [url],
        alternates,
        ogLocales: [
          ["og:locale", ogLocale],
          ...HOMEPAGES.filter((other) => other.url !== url).map((other) => [
            "og:locale:alternate",
            other.ogLocale,
          ]),
        ],
      });
    }
  });

  test("an untranslated page has no hreflang", () => {
    expect(readLanguageTags(SITE_URL + UNTRANSLATED_PAGE)).toEqual({
      lang: "en",
      canonicals: [SITE_URL + UNTRANSLATED_PAGE],
      alternates: [],
      ogLocales: [["og:locale", "en_US"]],
    });
  });

  test("every page's hreflang links are reciprocal and exist", () => {
    const urls = parseSitemap();

    for (const url of urls) {
      const { lang, canonicals, alternates } = readLanguageTags(url);

      expect(canonicals, `canonical of ${url}`).toEqual([url]);

      if (alternates.length === 0) {
        // Only an English page can be without other languages
        expect(lang, `lang of ${url}`).toBe("en");
        continue;
      }

      expect(alternates, `own hreflang on ${url}`).toContainEqual([lang, url]);
      expect(
        alternates.filter(([code]) => code === "x-default"),
        `x-default on ${url}`,
      ).toEqual([["x-default", alternates.find(([c]) => c === "en")?.[1]]]);

      for (const [, alternate] of alternates) {
        expect(urls, `${alternate} in the sitemap`).toContain(alternate);
        expect(existsSync(toDistPath(alternate)), alternate).toBe(true);
        expect(
          readLanguageTags(alternate).alternates,
          `hreflang on ${alternate}`,
        ).toEqual(alternates);
      }
    }
  });

  test("the German homepage's title and description are translated", () => {
    const [english, german] = [ENGLISH_HOME, GERMAN_HOME].map((url) => {
      const html = readFileSync(toDistPath(url), "utf-8");

      return [
        /<title>([^<]+)/.exec(html)?.[1],
        /<meta name="description" content="([^"]+)"/.exec(html)?.[1],
        /<meta property="og:title" content="([^"]+)"/.exec(html)?.[1],
        /<meta property="og:description" content="([^"]+)"/.exec(html)?.[1],
        /<meta property="og:image:alt" content="([^"]+)"/.exec(html)?.[1],
      ];
    });

    for (const [i, text] of german?.entries() ?? []) {
      expect(text).toBeTruthy();
      expect(text).not.toBe(english?.[i]);
    }
  });

  test("the sitemap lists the German homepage", () => {
    expect(parseSitemap()).toContain(GERMAN_HOME);
  });
});

test.describe("Falling back to English", () => {
  for (const [locale, { englishOnly }] of Object.entries(TRANSLATED_LOCALES)) {
    const home = `/${locale}/`;

    test(`the nav, sidebar and pager on ${home} badge the links that go to English pages`, async ({
      page,
    }) => {
      await page.goto(`${home}guide`);

      const links = await page
        .locator(".VPNavBarMenuLink, .VPSidebarItem a, .pager-link .title")
        .evaluateAll((labels) =>
          labels.map((label) => {
            const badges = [...label.querySelectorAll(".english-only-badge")];

            return {
              href: label.closest("a")?.getAttribute("href") ?? "",
              text: label.textContent,
              badges: badges.map((badge) => [
                badge.textContent,
                badge.getAttribute("title"),
              ]),
            };
          }),
        );

      expect(links.length).toBeGreaterThan(0);

      for (const { href, text, badges } of links) {
        const isEnglish = isEnglishPage(home, href);

        expect(badges, `${text} -> ${href}`).toEqual(
          isEnglish ? [["EN", englishOnly]] : [],
        );
        expect(text).not.toContain("(EN)");
        expect(isEnglish && hasVersion(home, href), href).toBe(false);
      }
    });

    test(`screen readers get the badge's meaning on ${home}`, async ({
      page,
    }) => {
      await page.goto(home);

      for (const link of await page
        .locator(".VPNavBarMenuLink:has(.english-only-badge)")
        .all()) {
        const label = (await link.textContent())?.replace(/\sEN$/, "");

        await expect(link).toHaveAccessibleName(`${label} ${englishOnly}`);
      }
    });

    test(`sidebar badges on ${home} stay on the label's last line`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto(`${home}guide`);

      const strays = await page
        .locator(".VPSidebarItem .text:has(.english-only-badge)")
        .evaluateAll((labels) =>
          labels
            .filter((label) => {
              const range = label.ownerDocument.createRange();

              range.setStart(label, 0);
              range.setEnd(label, 1);

              const lastLine = [...range.getClientRects()].at(-1);
              const badge = label
                .querySelector(".english-only-badge")
                ?.getBoundingClientRect();

              return !lastLine || !badge || badge.top > lastLine.bottom;
            })
            .map((label) => label.textContent),
        );

      expect(strays).toEqual([]);
    });

    test(`links in the text of ${home} pages declare an English target`, async ({
      page,
    }) => {
      for (const path of ["", "guide", "installation/upgrading"]) {
        await page.goto(home + path);

        const links = await page
          .locator(".vp-doc a[href]")
          .evaluateAll((anchors) =>
            anchors.map((a) => ({
              href: a.getAttribute("href") ?? "",
              hreflang: a.getAttribute("hreflang"),
            })),
          );

        expect(links.length).toBeGreaterThan(0);

        for (const { href, hreflang } of links) {
          expect(hreflang, `${href} on ${home}${path}`).toBe(
            isEnglishPage(home, href) ? "en" : null,
          );
        }
      }
    });
  }

  test("the German nav is translated", async ({ page }) => {
    await page.goto("/de/");
    await expect(page.locator(".VPNavBarMenu")).toContainText("Funktionen");
  });

  test("an English page has no badges or hreflang links", async ({ page }) => {
    await page.goto("/guide");
    await expect(page.locator(".VPSidebarItem a").first()).toBeVisible();
    await expect(page.locator(".english-only, a[hreflang]")).toHaveCount(0);
  });

  // Translated labels, the badges and the picker all take up room, and a
  // sidebar leaves the bar less of it
  for (const path of ["/", ...TRANSLATED_HOMES].flatMap((home) => [
    home,
    `${home}installation`,
  ])) {
    for (const width of [1024, 1280, 1366, 1440]) {
      test(`the nav bar on ${path} fits at ${width}px`, async ({ page }) => {
        expect(await navBarRightEdge(page, path, width)).toBeLessThanOrEqual(
          width,
        );
      });
    }
  }

  // Whether the bar fits this narrow depends on the machine's fonts, and the
  // English one overflows on some. So only hold a language to the English bar.
  for (const home of TRANSLATED_HOMES) {
    for (const width of [930, 960]) {
      test(`the nav bar on ${home} is no wider than the English one at ${width}px`, async ({
        page,
      }) => {
        const english = await navBarRightEdge(page, "/", width);
        const translated = await navBarRightEdge(page, home, width);

        expect(translated).toBeLessThanOrEqual(english + NAV_WIDTH_SLACK);
      });
    }
  }

  // Trivial until a page the homepage links to is translated
  test("the German page's own links prefer German pages", async ({ page }) => {
    await page.goto("/de/");

    const hrefs = await page
      .locator(".VPContent a[href^='/']")
      .evaluateAll((anchors) =>
        anchors.map((a) => a.getAttribute("href") ?? ""),
      );

    expect(hrefs.length).toBeGreaterThan(0);

    for (const href of hrefs.filter((h) => !h.startsWith("/de/"))) {
      expect(hasVersion("/de/", href.replace(/#.*/, "")), href).toBe(false);
    }
  });

  test("only the German homepage says you can chat in German", async ({
    page,
  }) => {
    await page.goto("/de/");
    await expect(page.locator(".language-note")).toContainText("auf Deutsch");
    await page.goto("/");
    await expect(page.locator(".language-note")).toHaveCount(0);
  });
});

test.describe("Machine translation note", () => {
  const NOTE = ".translation-note";

  test("is built into every translated page and no English one", () => {
    for (const url of parseSitemap()) {
      const html = readFileSync(toDistPath(url), "utf-8");
      const count = html.match(/class="translation-note/g)?.length ?? 0;
      const isTranslated = TRANSLATED_HOMES.some((home) =>
        url.startsWith(SITE_URL + home),
      );

      expect(count, url).toBe(isTranslated ? 1 : 0);
    }
  });

  for (const [locale, strings] of Object.entries(TRANSLATED_LOCALES)) {
    for (const [path, content] of [
      [`/${locale}/`, ".VPHome .vp-doc"],
      [`/${locale}/installation`, ".VPDoc .vp-doc"],
    ] as const) {
      test(`links to the guide for fixes, below the text of ${path}`, async ({
        page,
      }) => {
        await page.goto(path);

        const note = page.locator(NOTE);
        const link = note.getByRole("link", {
          name: strings.translationNoteLink,
          exact: true,
        });

        await expect(note).toBeVisible();
        await expect(note).toContainText(strings.translationNote);
        await expect(link).toHaveAttribute(
          "href",
          `/${locale}/support/translations`,
        );
        await expect(link).not.toHaveAttribute("target");

        const contentBox = await page.locator(content).boundingBox();
        const noteBox = await note.boundingBox();

        expect(noteBox?.y).toBeGreaterThanOrEqual(
          (contentBox?.y ?? Infinity) + (contentBox?.height ?? 0),
        );
      });
    }
  }

  test("is not on English pages", async ({ page }) => {
    for (const path of ["/", "/installation"]) {
      await page.goto(path);
      await expect(page.locator(".VPFooter")).toBeVisible();
      await expect(page.locator(NOTE)).toHaveCount(0);
    }
  });
});

test.describe("Correcting a translation", () => {
  const EDIT_LINK = ".VPDocFooter .edit-link-button";
  const HELP_PAGE = "support/translations";

  for (const [locale, strings] of Object.entries(TRANSLATED_LOCALES)) {
    test(`the help page exists in ${locale} and names the edit link`, async ({
      page,
    }) => {
      expect(parseSitemap()).toContain(`${SITE_URL}/${locale}/${HELP_PAGE}`);
      await page.goto(`/${locale}/installation`);
      await page.locator(".translation-note a").click();
      await expect(page).toHaveURL(`/${locale}/${HELP_PAGE}`);
      await expect(page.locator("html")).toHaveAttribute("lang", strings.lang);
      await expect(page.locator(".vp-doc")).toContainText(strings.editPage);
    });

    // The first page includes partials; the link still edits the page itself
    for (const path of ["installation", "support/known-issues"]) {
      test(`the edit link opens /${locale}/${path} on GitHub`, async ({
        page,
      }) => {
        const file = `docs/${locale}/${path}.md`;

        await page.goto(`/${locale}/${path}`);

        const link = page.locator(EDIT_LINK);

        await expect(link).toHaveText(strings.editPage);
        await expect(link).toHaveAttribute(
          "href",
          `https://github.com/adamjmurray/producer-pal/edit/dev/${file}`,
        );
        expect(existsSync(file), file).toBe(true);
      });
    }
  }

  test("English pages have no edit link", async ({ page }) => {
    expect(parseSitemap()).toContain(`${SITE_URL}/${HELP_PAGE}`);

    for (const path of ["/installation", `/${HELP_PAGE}`]) {
      await page.goto(path);
      await expect(page.locator(".VPDocFooter")).toBeVisible();
      await expect(page.locator(EDIT_LINK)).toHaveCount(0);
    }
  });
});

test.describe("Language picker", () => {
  for (const { name, width, picker, button } of PICKERS) {
    for (const [path, heading, active, other, otherPath] of [
      ["/", "Language", "English", "Deutsch", "/de/"],
      ["/de/", "Sprache", "Deutsch", "English", "/"],
    ] as const) {
      test(`the ${name} marks the current language on ${path}`, async ({
        page,
      }) => {
        await page.setViewportSize({ width, height: 900 });
        await page.goto(path);
        await page.locator(button).click();

        const list = page
          .locator(picker)
          .getByRole("list", { name: heading, exact: true });
        const current = list.locator('[aria-current="true"]');

        await expect(list.getByRole("listitem")).toHaveCount(HOMEPAGES.length);
        await expect(current).toHaveText(active);
        await expect(current.locator("svg")).toBeVisible();
        await expect(list.getByRole("link", { name: active })).toHaveCount(0);
        await expect(list.getByRole("link", { name: other })).toHaveAttribute(
          "href",
          otherPath,
        );

        await expect(page.locator(`${picker} .language-label`)).toHaveText(
          heading,
        );
      });
    }
  }

  test("the button names the current language", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/de/");

    const button = page.getByRole("button", {
      name: "Sprache ändern: Deutsch",
    });

    await expect(button.getByText("Deutsch")).toBeVisible();
    await page.setViewportSize({ width: 1280, height: 900 });
    await expect(button.getByText("DE", { exact: true })).toBeVisible();
    await expect(button.getByText("Deutsch")).toBeHidden();
  });

  test("switches between the homepages", async ({ page }) => {
    await page.goto("/");
    await page.locator(PICKER).hover();
    await page.locator(PICKER).getByRole("link", { name: "Deutsch" }).click();
    await expect(page).toHaveURL("/de/");
    await expect(page.locator("html")).toHaveAttribute("lang", "de");

    await page.locator(PICKER).hover();
    await page.locator(PICKER).getByRole("link", { name: "English" }).click();
    await expect(page).toHaveURL("/");
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
  });

  test("leaves one set of keywords and image text behind", async ({ page }) => {
    const readTexts = (): Promise<string[]> =>
      page
        .locator('meta[name="keywords"], meta[property="og:image:alt"]')
        .evaluateAll((tags) =>
          tags
            .map((tag) => tag.getAttribute("content") ?? "")
            .toSorted((a, b) => a.localeCompare(b)),
        );

    await page.goto("/de/");

    const german = await readTexts();

    await page.goto("/");

    const english = await readTexts();

    expect(english).toHaveLength(2);
    await page.locator(PICKER).hover();
    await page.locator(PICKER).getByRole("link", { name: "Deutsch" }).click();
    await expect(page.locator("html")).toHaveAttribute("lang", "de");
    await expect.poll(readTexts).toEqual(german);
    await page.locator(PICKER).hover();
    await page.locator(PICKER).getByRole("link", { name: "English" }).click();
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await expect.poll(readTexts).toEqual(english);
  });

  test("is hidden on a page with no translation", async ({ page }) => {
    await page.goto(UNTRANSLATED_PAGE);
    await expect(page.locator(".VPNavBar")).toBeVisible();
    await expect(page.locator(PICKER)).toHaveCount(0);
    await expect(page.locator(".LanguageList")).toHaveCount(0);

    for (const home of TRANSLATED_HOMES) {
      await expect(page.locator(`a[href^="${home}"]`)).toHaveCount(0);
    }
  });
});

test("a missing German page says so in German", async ({ page }) => {
  await page.goto("/de/no-such-page");
  await expect(page.locator(".NotFound .title")).toHaveText(
    "Seite nicht gefunden",
  );
  await expect(page.locator(".NotFound .link")).toHaveAttribute("href", "/de/");
});

test.describe("Search", () => {
  test("finds German text on the German site", async ({ page }) => {
    await page.goto("/de/");
    await page.getByRole("button", { name: "Suchen" }).click();
    await page.locator(".VPLocalSearchBox input").fill("Fehlerberichte");
    await expect(
      page.locator(".VPLocalSearchBox .result").first(),
    ).toHaveAttribute("href", /^\/de\//);
  });

  // Japanese has no spaces, so this word sits inside a longer run of text
  test("finds a Japanese word from the middle of a sentence", async ({
    page,
  }) => {
    await page.goto("/ja/");
    await page.getByRole("button", { name: "検索" }).click();
    await page.locator(".VPLocalSearchBox input").fill("再起動");
    await expect(
      page.locator(".VPLocalSearchBox .result").first(),
    ).toHaveAttribute("href", /^\/ja\//);
  });

  test("still finds English pages on the English site", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Search" }).click();
    await page.locator(".VPLocalSearchBox input").fill("troubleshooting");
    await expect(
      page.locator(".VPLocalSearchBox .result").first(),
    ).toHaveAttribute("href", /^\/(?:guide|support|installation)/);
  });
});

/** Rounding and sub-pixel differences between two renders of the bar */
const NAV_WIDTH_SLACK = 8;

/**
 * Find where the nav bar's rightmost visible control ends.
 * @param page - Playwright page
 * @param path - Page to load
 * @param width - Viewport width in pixels
 * @returns The right edge in pixels from the viewport's left
 */
async function navBarRightEdge(
  page: Page,
  path: string,
  width: number,
): Promise<number> {
  await page.setViewportSize({ width, height: 800 });
  await page.goto(path);

  return page
    .locator(".VPNavBar a:visible, .VPNavBar button:visible")
    .evaluateAll((elements) =>
      Math.max(...elements.map((el) => el.getBoundingClientRect().right)),
    );
}
