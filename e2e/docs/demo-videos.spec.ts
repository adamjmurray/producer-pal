// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, type Page, test } from "@playwright/test";
import { TRANSLATED_LOCALES } from "../../docs/.vitepress/localization/locales.ts";
import { DIST_DIR } from "./docs-test-helpers.ts";

const TITLES = [
  "Ableton Live Project Management with Producer Pal",
  "Claude Desktop vs Ableton Live in 2026",
  "Transforming MIDI with AI in Ableton via Producer Pal",
  "Talking to Ableton Live with AI (via OpenAI Realtime 2)",
];

/** Each homepage's text for the play button, with `:title` for the video's title. */
const PLAY_LABELS: [string, string][] = [
  ["/", "Play video: :title"],
  ...Object.entries(TRANSLATED_LOCALES).map(
    ([locale, { playVideo }]): [string, string] => [`/${locale}/`, playVideo],
  ),
];

test("homepage contacts no other site until a video is clicked", async ({
  page,
  baseURL,
}) => {
  const otherSites: string[] = [];

  // Stub every other site, so the test needs no internet.
  await page.route(
    (url) => url.origin !== baseURL,
    (route) => {
      otherSites.push(route.request().url());

      return route.fulfill({ contentType: "text/html", body: "" });
    },
  );
  await page.goto("/");

  const videos = page.locator(".demo-video");
  const thumbnails = videos.locator("img");

  await expect(thumbnails).toHaveCount(4);

  // Lazy images load once scrolled to; a missing file has width 0.
  for (const thumbnail of await thumbnails.all()) {
    await thumbnail.scrollIntoViewIfNeeded();
    await expect(thumbnail).toHaveJSProperty("naturalWidth", 1280);
  }

  await page.waitForLoadState("networkidle");
  await expect(page.locator("iframe")).toHaveCount(0);
  expect(otherSites).toEqual([]);

  // By keyboard, which also proves the thumbnail is a real button.
  await page
    .getByRole("button", { name: "Play video: Claude Desktop vs Ableton" })
    .press("Enter");

  const player = page.locator("iframe");
  const playerUrl =
    "https://www.youtube-nocookie.com/embed/_p6Qll5Mqcs?autoplay=1";

  await expect(player).toHaveCount(1);
  await expect(player).toHaveAttribute("src", playerUrl);
  await expect(player).toBeFocused();
  await expect.poll(() => otherSites).toEqual([playerUrl]);
  await expect(videos.locator("button")).toHaveCount(3);
});

test("a video thumbnail plays on click and isn't zoomable", async ({
  page,
}) => {
  await page.route("https://www.youtube-nocookie.com/**", (route) =>
    route.fulfill({ contentType: "text/html", body: "" }),
  );
  await page.goto("/");

  const player = page.locator(".demo-video iframe");

  await expect(page.locator(".demo-video img").first()).not.toHaveCSS(
    "cursor",
    "zoom-in",
  );

  // A click before the page's scripts are ready does nothing, so retry.
  await expect(async () => {
    if ((await player.count()) === 0) {
      await page.locator(".demo-video button").first().click();
    }

    await expect(player).toHaveCount(1, { timeout: 1000 });
  }).toPass();
  await expect(page.locator(".zoom-backdrop")).toHaveCount(0);
});

for (const [path, label] of PLAY_LABELS) {
  test(`the play buttons on ${path} are in the page's language`, async ({
    page,
  }) => {
    await page.goto(path);
    await expectPlayLabels(page, label);
  });

  test.describe("without JavaScript", () => {
    test.use({ javaScriptEnabled: false });

    test(`the play buttons in the HTML of ${path} are in the page's language`, async ({
      page,
    }) => {
      await page.goto(path);
      await expectPlayLabels(page, label);
    });
  });
}

test("every translated play button has its own words and the title", () => {
  const labels = PLAY_LABELS.map(([, label]) => label);

  expect(new Set(labels).size).toBe(labels.length);

  for (const label of labels) {
    expect(label).toContain(":title");
  }
});

test("the downloadable homepage markdown links to the videos", () => {
  const markdown = readFileSync(join(DIST_DIR, "markdown/index.md"), "utf-8");

  expect(markdown).toContain(
    '<a href="https://www.youtube.com/watch?v=_p6Qll5Mqcs">Claude Desktop vs Ableton Live in 2026</a>',
  );
  expect(markdown).not.toContain("<DemoVideo");
});

/**
 * Check what a screen reader calls each video's button.
 * @param page the open homepage
 * @param label the expected text, with `:title` for the video's title
 */
async function expectPlayLabels(page: Page, label: string): Promise<void> {
  const buttons = page.locator(".demo-video button");

  await expect(buttons).toHaveCount(TITLES.length);

  for (const [i, title] of TITLES.entries()) {
    await expect(buttons.nth(i)).toHaveAccessibleName(
      label.replace(":title", title),
    );
  }
}
