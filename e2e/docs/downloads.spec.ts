// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic), Codex (OpenAI)
// SPDX-License-Identifier: MIT

import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import { readZip } from "#src/test/fixtures/read-zip.ts";
import { codexPluginSchema } from "./codex-plugin-test-helpers.ts";
import { DIST_DIR } from "./docs-test-helpers.ts";

const ZIPS = [
  "producer-pal-skill.zip",
  "producer-pal-all-skills.zip",
  "producer-pal-codex.zip",
];

/**
 * Collect every /downloads/ href in the built site. sitemap.spec.ts skips
 * anchors carrying a `download` attribute, so testing the generated filenames
 * alone would let a typo'd href ship as a 404 with the suite green.
 */
function findDownloadHrefs(): string[] {
  const hrefs = new Set<string>();

  for (const entry of readdirSync(DIST_DIR, { recursive: true })) {
    const file = String(entry);

    if (!file.endsWith(".html")) {
      continue;
    }

    const html = readFileSync(join(DIST_DIR, file), "utf8");

    for (const [, href] of html.matchAll(/href="(\/downloads\/[^"]+)"/g)) {
      if (href != null) {
        hrefs.add(href);
      }
    }
  }

  return [...hrefs].toSorted();
}

const linkedHrefs = findDownloadHrefs();

test.describe("Downloads", () => {
  for (const zip of ZIPS) {
    test(`${zip} is linked from the docs`, () => {
      expect(linkedHrefs).toContain(`/downloads/${zip}`);
    });
  }

  test("Codex ZIP contains the manifest, icons and local MCP configuration", async ({
    request,
  }) => {
    const response = await request.get("/downloads/producer-pal-codex.zip");

    expect(response.status()).toBe(200);

    const files = readZip(await response.body());
    const errors = codexPluginSchema(files);

    expect(errors, errors.join("\n")).toEqual([]);
  });

  for (const href of linkedHrefs) {
    test(`${href} is served`, async ({ request }) => {
      const response = await request.get(href);

      expect(response.status()).toBe(200);

      const body = await response.body();

      expect(body.subarray(0, 2).toString("ascii")).toBe("PK");
      expect(body.byteLength).toBeGreaterThan(1000);
    });
  }
});
