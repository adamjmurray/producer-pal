// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { readFileSync } from "node:fs";
import { expect, type Page, test } from "@playwright/test";
import { TRANSLATED_LOCALES } from "../../docs/.vitepress/localization/locales.ts";
import { SITE_URL, toDistPath } from "./docs-test-helpers.ts";

const SUGGESTION = ".language-suggestion";
const YOUTUBE = /^https:\/\/www\.youtube\.com\//;
const HERO = ".VPHomeHero h1";
const GERMAN = TRANSLATED_LOCALES.de?.languageSuggestion ?? "";
const FRENCH = TRANSLATED_LOCALES.fr?.languageSuggestion ?? "";

/** All that the feature may ever store. */
const FLAG = {
  store: "localStorage",
  name: "producer-pal-language-suggestion-dismissed",
  value: "1",
};

test.describe("Language suggestion", () => {
  // Not part of this feature: the homepage's embedded YouTube videos, which make
  // requests and set cookies of their own. An empty page stands in for them.
  test.beforeEach(async ({ page }) => {
    await page.route(YOUTUBE, (route) =>
      route.fulfill({ contentType: "text/html", body: "" }),
    );
  });

  for (const [locale, strings] of Object.entries(TRANSLATED_LOCALES)) {
    test.describe(`in a ${locale} browser`, () => {
      test.use({ locale });

      test("links to the translated homepage", async ({ page }) => {
        await page.goto("/");

        const link = page.locator(SUGGESTION).getByRole("link", {
          name: strings.languageSuggestion,
          exact: true,
        });

        await expect(link).toBeVisible();
        await expect(link).toHaveAttribute("href", `/${locale}/`);
        await expect(link).toHaveAttribute("hreflang", strings.lang);
        await expect(page.locator(SUGGESTION)).toHaveAttribute(
          "lang",
          strings.lang,
        );
        await link.click();
        await expect(page).toHaveURL(`/${locale}/`);
        await expect(page.locator(SUGGESTION)).toHaveCount(0);
        expect(await readStorage(page)).toEqual([]);
      });

      for (const width of [375, 1440]) {
        test(`fits between the nav bar and the hero at ${width}px`, async ({
          page,
        }) => {
          await page.setViewportSize({ width, height: 800 });
          await page.goto("/");
          await expect(page.locator(SUGGESTION)).toBeAttached();

          const edges = async (
            selector: string,
          ): Promise<{ top: number; bottom: number }> => {
            const box = await page.locator(selector).boundingBox();

            return {
              top: box?.y ?? NaN,
              bottom: (box?.y ?? NaN) + (box?.height ?? NaN),
            };
          };

          const line = await edges(`${SUGGESTION} .line`);

          expect(line.top).toBeGreaterThanOrEqual(
            (await edges(".VPNavBar")).bottom,
          );

          for (const below of [HERO, ".VPHero .prompt-to-music"]) {
            expect(line.bottom, below).toBeLessThanOrEqual(
              (await edges(below)).top,
            );
          }
        });
      }
    });
  }

  for (const [languages, text] of [
    [["en-US"], null],
    [["en-US", "de"], null],
    [["pt", "en-GB", "de"], null],
    [["pt", "nl"], null],
    [["de", "en"], GERMAN],
    [["de-AT"], GERMAN],
    [["pt", "fr"], FRENCH],
  ] as const) {
    test(`${languages.join(", ")} gets ${text ?? "nothing"}`, async ({
      page,
    }) => {
      await preferLanguages(page, languages);
      await page.goto("/");
      await waitUntilMounted(page);
      await expect(page.locator(SUGGESTION)).toHaveText(
        text == null ? [] : [text],
      );
    });
  }

  for (const [languages, language, text] of [
    [undefined, "de-DE", GERMAN],
    [[], "de-DE", GERMAN],
    [undefined, "en-US", null],
    [undefined, undefined, null],
  ] as const) {
    test(`a browser with languages ${JSON.stringify(languages)} and language ${language} gets ${text ?? "nothing"}`, async ({
      page,
    }) => {
      const errors: string[] = [];

      page.on("pageerror", (error) => errors.push(error.message));
      await preferLanguages(page, languages, language);
      await page.goto("/");
      await waitUntilMounted(page);
      await expect(page.locator(SUGGESTION)).toHaveText(
        text == null ? [] : [text],
      );
      expect(errors).toEqual([]);
    });
  }

  test("isn't in the built homepage", () => {
    const html = readFileSync(toDistPath(`${SITE_URL}/`), "utf-8");

    expect(html).not.toContain("language-suggestion");

    for (const strings of Object.values(TRANSLATED_LOCALES)) {
      expect(html).not.toContain(strings.languageSuggestion);
    }
  });

  test.describe("in a German browser", () => {
    test.use({ locale: "de-DE" });

    test("is only on the English homepage", async ({ page }) => {
      for (const path of ["/installation", "/de/", "/fr/"]) {
        await page.goto(path);
        await waitUntilMounted(page);
        await expect(page.locator(SUGGESTION)).toHaveCount(0);
      }
    });

    test("appears without errors or moving the page", async ({ page }) => {
      const errors: string[] = [];

      page.on("console", (message) => {
        // Vue reports a hydration mismatch this way
        if (message.type() === "error") {
          errors.push(message.text());
        }
      });
      page.on("pageerror", (error) => errors.push(error.message));

      await page.goto("/");
      await expect(page.locator(SUGGESTION)).toBeAttached();

      const withLine = await page.locator(HERO).boundingBox();

      await closeButton(page).click();
      await expect(page.locator(SUGGESTION)).toHaveCount(0);
      expect(await page.locator(HERO).boundingBox()).toEqual(withLine);
      expect(errors).toEqual([]);
    });

    test("comes and goes when moving around the site", async ({ page }) => {
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto("/");
      await expect(page.locator(SUGGESTION)).toHaveText(GERMAN);
      // Gone after a full page load, which would make this test pointless
      await page.evaluate("window.isSameLoad = true");

      await page
        .locator(".VPNavBarMenu")
        .getByRole("link", { name: "Guide", exact: true })
        .click();
      await expect(page).toHaveURL("/guide");
      await expect(page.locator(".VPDoc h1")).toBeVisible();
      await expect(page.locator(SUGGESTION)).toHaveCount(0);

      await page.locator(".VPNavBarTitle a").click();
      await expect(page).toHaveURL("/");
      await expect(page.locator(SUGGESTION)).toHaveText(GERMAN);

      await page.locator(SUGGESTION).getByRole("link").click();
      await expect(page).toHaveURL("/de/");
      await expect(page.locator("html")).toHaveAttribute("lang", "de");
      await expect(page.locator(SUGGESTION)).toHaveCount(0);
      expect(await page.evaluate("window.isSameLoad")).toBe(true);
    });

    // Breaking either rule could require a cookie banner. A phone shows fewer
    // links, so there the browser fetches the German page's file only for this
    // one. That's fine: it comes from this site.
    for (const width of [375, 1440]) {
      test(`stores only a flag, when closed, and contacts no other site at ${width}px`, async ({
        page,
        baseURL,
      }) => {
        const requests: string[] = [];

        page.context().on("request", (request) => requests.push(request.url()));

        await page.setViewportSize({ width, height: 800 });
        await page.goto("/");
        await expect(page.locator(SUGGESTION)).toBeAttached();
        await page.waitForLoadState("networkidle");
        expect(await readStorage(page)).toEqual([]);

        await closeButton(page).click();
        await expect(page.locator(SUGGESTION)).toHaveCount(0);
        await page.waitForLoadState("networkidle");
        expect(await readStorage(page)).toEqual([FLAG]);

        await page.reload();
        await waitUntilMounted(page);
        await expect(page.locator(SUGGESTION)).toHaveCount(0);
        await page.waitForLoadState("networkidle");
        expect(await readStorage(page)).toEqual([FLAG]);

        const elsewhere = requests.filter(
          (url) => new URL(url).origin !== baseURL && !YOUTUBE.test(url),
        );

        expect(requests).toContain(`${baseURL}/`);
        expect(elsewhere).toEqual([]);
      });
    }

    test("still shows and closes when storage is blocked", async ({ page }) => {
      await page.addInitScript(
        `for (const method of ["getItem", "setItem"]) {
          Storage.prototype[method] = () => { throw new Error("blocked"); };
        }`,
      );
      await page.goto("/");
      await closeButton(page).click();
      await expect(page.locator(SUGGESTION)).toHaveCount(0);
      await page.reload();
      await expect(page.locator(SUGGESTION)).toBeAttached();
    });
  });
});

/**
 * @param page - Playwright page
 * @returns The suggestion's close button, in German
 */
function closeButton(page: Page): ReturnType<Page["getByRole"]> {
  return page.getByRole("button", {
    name: TRANSLATED_LOCALES.de?.closeLanguageSuggestion,
    exact: true,
  });
}

/**
 * Set the browser's languages. Playwright's own setting takes only one.
 * @param page - Playwright page
 * @param languages - `navigator.languages`, most wanted first
 * @param language - `navigator.language`
 */
async function preferLanguages(
  page: Page,
  languages: readonly string[] | undefined,
  language = languages?.[0],
): Promise<void> {
  await page.addInitScript(
    `Object.defineProperties(navigator, {
      languages: { get: () => ${JSON.stringify(languages)} },
      language: { get: () => ${JSON.stringify(language)} },
    });`,
  );
}

/**
 * Wait until the suggestion would be there, so that a check for its absence
 * means something.
 * @param page - Playwright page
 */
async function waitUntilMounted(page: Page): Promise<void> {
  await page.waitForFunction(
    `document.querySelector("#app")?.__vue_app__ != null`,
  );
}

/**
 * @param page - Playwright page
 * @returns Everything the browser holds for the site: cookies, both kinds of web
 *   storage and databases. Leaves out the light or dark setting, which VitePress
 *   itself always stores.
 */
async function readStorage(page: Page): Promise<unknown[]> {
  const cookies = await page.context().cookies();
  const stored = await page.evaluate<{ store: string; name: string }[]>(
    `(async () => [
      ...Object.entries(localStorage).map(([name, value]) => (
        { store: "localStorage", name, value })),
      ...Object.entries(sessionStorage).map(([name, value]) => (
        { store: "sessionStorage", name, value })),
      ...(await indexedDB.databases()).map(({ name }) => (
        { store: "indexedDB", name })),
    ])()`,
  );

  return [
    ...cookies.map(({ name, value }) => ({ store: "cookie", name, value })),
    ...stored,
  ].filter(({ name }) => name !== "vitepress-theme-appearance");
}
