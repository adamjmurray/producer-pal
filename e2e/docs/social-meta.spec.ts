// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import {
  DIST_DIR,
  parseSitemap,
  SITE_URL,
  toDistPath,
} from "./docs-test-helpers.ts";

const SOCIAL_IMAGE = `${SITE_URL}/producer-pal-social-card.png`;

/**
 * Read every `<meta>` tag in a built page, keyed by its `property` or `name`.
 * Values are arrays so the tests can catch duplicate tags — two og:titles make
 * the preview a coin flip.
 * @param html the page's built HTML
 * @returns each meta key mapped to every content value found for it
 */
function readMetaTags(html: string): Map<string, string[]> {
  const tags = new Map<string, string[]>();

  for (const [, attrs] of html.matchAll(/<meta\s([^>]*)>/g)) {
    if (attrs == null) {
      continue;
    }

    const key =
      /(?:property|name)="([^"]+)"/.exec(attrs)?.[1] ??
      /(?:property|name)='([^']+)'/.exec(attrs)?.[1];
    const content =
      /content="([^"]*)"/.exec(attrs)?.[1] ??
      /content='([^']*)'/.exec(attrs)?.[1];

    if (key == null || content == null) {
      continue;
    }

    tags.set(key, [...(tags.get(key) ?? []), content]);
  }

  return tags;
}

/**
 * Read the canonical URL from a built page.
 * @param html the page's built HTML
 * @returns the canonical href, or undefined when the page has none
 */
function readCanonical(html: string): string | undefined {
  const link = /<link\s[^>]*rel="canonical"[^>]*>/.exec(html)?.[0];

  return link == null ? undefined : /href="([^"]+)"/.exec(link)?.[1];
}

// One test for every page: Playwright shards by test count, so hundreds of
// instant tests would leave the slow specs bunched together in CI.
test("every page has its own social sharing meta tags", () => {
  const homeTitle = readMetaTags(
    readFileSync(join(DIST_DIR, "index.html"), "utf-8"),
  ).get("og:title")?.[0];

  for (const absoluteUrl of parseSitemap()) {
    checkSocialTags(absoluteUrl, homeTitle);
  }
});

/**
 * Check one page's tags. The checks are soft, so one run lists every bad page.
 * @param absoluteUrl the page's sitemap URL
 * @param homeTitle the English homepage's og:title
 */
function checkSocialTags(
  absoluteUrl: string,
  homeTitle: string | undefined,
): void {
  const route = new URL(absoluteUrl).pathname;
  const html = readFileSync(toDistPath(absoluteUrl), "utf-8");
  const meta = readMetaTags(html);
  const canonical = readCanonical(html);

  // One value each, or the preview depends on which tag the crawler reads
  // first. VitePress dedupes page overrides against the site-wide `head`,
  // and this is what catches that silently breaking.
  for (const key of ["og:title", "og:description", "og:url"]) {
    expect.soft(meta.get(key), `${key} on ${route}`).toHaveLength(1);
    expect.soft(meta.get(key)?.[0], `${key} on ${route}`).toBeTruthy();
  }

  // og:url is the URL Facebook and Discord resolve a share to, so it has
  // to track the canonical rather than pointing everything at the homepage.
  expect.soft(meta.get("og:url")?.[0], `og:url on ${route}`).toBe(canonical);

  // Every page needs its own title, or deep links preview as the homepage.
  if (route !== "/") {
    expect
      .soft(meta.get("og:title")?.[0], `og:title on ${route}`)
      .not.toBe(homeTitle);
  }

  // twitter:* would override the og:* fallback on X. Only twitter:card
  // belongs here — anything else drifts out of sync with the og tags.
  const twitterKeys = [...meta.keys()].filter((key) =>
    key.startsWith("twitter:"),
  );

  expect
    .soft(twitterKeys, `twitter tags on ${route}`)
    .toEqual(["twitter:card"]);

  // summary_large_image needs a 2:1 image; a square gets cropped or
  // downgraded to a small card.
  for (const [key, value] of [
    ["twitter:card", "summary_large_image"],
    ["og:image", SOCIAL_IMAGE],
    ["og:image:width", "1200"],
    ["og:image:height", "630"],
  ] as const) {
    expect.soft(meta.get(key)?.[0], `${key} on ${route}`).toBe(value);
  }

  expect
    .soft(meta.get("og:image:alt")?.[0], `og:image:alt on ${route}`)
    .toBeTruthy();
}
