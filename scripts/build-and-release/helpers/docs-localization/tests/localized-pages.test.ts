// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { createMarkdownRenderer } from "vitepress";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { GERMAN } from "../../../../../docs/.vitepress/localization/de/strings.ts";
import { languageTags } from "../../../../../docs/.vitepress/localization/language-tags.ts";
import {
  localizeFrontmatterLinks,
  localizeLinks,
} from "../../../../../docs/.vitepress/localization/localize-links.ts";
import { localizeNavigation } from "../../../../../docs/.vitepress/localization/localize-navigation.ts";
import { localizeSitemap } from "../../../../../docs/.vitepress/localization/localize-sitemap.ts";
import {
  isRedirectStub,
  localizeHref,
  opensEnglishPage,
  pageVersions,
} from "../../../../../docs/.vitepress/localization/localized-pages.ts";

let docsDir: string;

// Translated: index and guide/chat-ui. English only: guide/device.
beforeAll(() => {
  docsDir = mkdtempSync(path.join(tmpdir(), "docs-localized-"));
  mkdirSync(path.join(docsDir, "guide"));
  mkdirSync(path.join(docsDir, "de/guide"), { recursive: true });

  for (const file of [
    "index.md",
    "guide/chat-ui.md",
    "guide/device.md",
    "de/index.md",
    "de/guide/chat-ui.md",
  ]) {
    writeFileSync(path.join(docsDir, file), "");
  }
});

afterAll(() => {
  rmSync(docsDir, { recursive: true, force: true });
});

describe("localizeHref", () => {
  it.each([
    ["/guide/chat-ui#models", "/de/guide/chat-ui#models"],
    ["/guide/chat-ui.md?x=1", "/de/guide/chat-ui?x=1"],
    ["/", "/de/"],
    ["/guide/device#top", "/guide/device#top"],
    ["/downloads/skill.zip", "/downloads/skill.zip"],
    // Relative links start from the English page's folder
    ["./chat-ui", "/de/guide/chat-ui"],
    ["./device", "/guide/device"],
    ["#models", "#models"],
    ["https://github.com/x", "https://github.com/x"],
    ["mailto:a@b.c", "mailto:a@b.c"],
  ])("turns %s into %s on a German guide page", (href, expected) => {
    expect(localizeHref(docsDir, "de", href, "guide/other")).toBe(expected);
  });

  it("leaves links on an English page alone", () => {
    expect(localizeHref(docsDir, "root", "./chat-ui", "guide/x")).toBe(
      "./chat-ui",
    );
  });
});

describe("opensEnglishPage", () => {
  it.each([
    ["de", "/guide/device#top", true],
    ["de", "/guide/device?x=1", true],
    ["de", "/", true],
    ["de", "/de/", false],
    ["de", "/de/guide/chat-ui", false],
    ["de", "/downloads/skill.zip", false],
    ["de", "//x.org/guide/device", false],
    ["de", "https://x.org/guide/device", false],
    ["de", "#top", false],
    ["root", "/guide/device", false],
  ])("on a %s page, %s: %s", (locale, href, expected) => {
    expect(opensEnglishPage(docsDir, locale, href)).toBe(expected);
  });
});

describe("localizeLinks", () => {
  it("localizes Markdown and HTML links, but not code", async () => {
    const md = await createMarkdownRenderer(docsDir);

    localizeLinks(md, docsDir);

    const source = `[a](/guide/chat-ui) <a class="x"
href="/guide/chat-ui">b</a>

<p><a href="/guide/device" class="y">c</a></p>

[d](/guide/device#top) [e](/downloads/skill.zip) [f](https://x.org/)

\`<a href="/guide/chat-ui">\``;
    const german = md.render(source, {
      relativePath: "de/index.md",
      cleanUrls: true,
    });

    expect(german.match(/href="[^"]*"/g)).toStrictEqual([
      'href="/de/guide/chat-ui"',
      'href="/de/guide/chat-ui"',
      'href="/guide/device"',
      'href="/guide/device#top"',
      'href="/downloads/skill.zip"',
      'href="https://x.org/"',
    ]);
    expect(german).toContain(
      '<a href="/guide/device" hreflang="en" class="y">c</a>',
    );
    expect(german).toContain('<a href="/guide/device#top" hreflang="en">d</a>');
    expect(german.match(/hreflang/g)).toHaveLength(2);
    expect(german).toContain("href=&quot;/guide/chat-ui&quot;");
    expect(md.render(source, { relativePath: "index.md" })).not.toMatch(
      /\/de\/|hreflang/,
    );
  });
});

describe("localizeLinks with snippets", () => {
  it("falls back to the file the English page shows", async () => {
    const md = await createMarkdownRenderer(docsDir);
    const render = (snippet: string): string =>
      md.render(`<<< ${snippet}`, {
        relativePath: "de/guide/chat-ui.md",
        path: path.join(docsDir, "de/guide/chat-ui.md"),
      });

    writeFileSync(path.join(docsDir, "a.py"), "english");
    expect(render("../a.py")).toContain("english");
    // From the docs root, so right in every language
    expect(render("@/a.py")).toContain("english");
    writeFileSync(path.join(docsDir, "de/a.py"), "deutsch");
    expect(render("../a.py")).toContain("deutsch");
  });
});

describe("redirect stubs", () => {
  const stub =
    "---\nhead:\n  - - meta\n    - http-equiv: refresh\n      content: 0; url=/new\n---\n";

  beforeAll(() => {
    writeFileSync(path.join(docsDir, "guide/old.md"), stub);
    writeFileSync(path.join(docsDir, "guide/moved.md"), stub);
    writeFileSync(path.join(docsDir, "de/guide/old.md"), stub);
    writeFileSync(path.join(docsDir, "de/guide/moved.md"), "");
  });

  it("aren't versions of a page", () => {
    expect(pageVersions(docsDir, "guide/old")).toStrictEqual([]);
    expect(
      pageVersions(docsDir, "guide/moved").map(({ locale }) => locale),
    ).toStrictEqual(["de"]);
  });

  it("are told apart by their refresh, however it is written", () => {
    const isStub = (frontmatter: string): boolean => {
      writeFileSync(
        path.join(docsDir, "guide/maybe.md"),
        `---\n${frontmatter}\n---\n`,
      );

      return isRedirectStub(docsDir, "guide/maybe.md");
    };

    expect(
      isStub("head:\n  - [meta, { http-equiv: refresh, content: 0 }]"),
    ).toBe(true);
    expect(
      isStub("head:\n  - [link, { rel: canonical, href: https://x.org/a }]"),
    ).toBe(false);
    expect(isStub("description: 'http-equiv: refresh'")).toBe(false);
    expect(isStub("title: A")).toBe(false);
  });

  it("get no hreflang, and nor does a translation of one", () => {
    for (const [locale, page, ogLocale] of [
      ["root", "guide/old", "en_US"],
      ["de", "guide/old", "de_DE"],
      ["root", "guide/moved", "en_US"],
      ["de", "guide/moved", "de_DE"],
    ] as const) {
      expect(
        languageTags("https://x.org", locale, pageVersions(docsDir, page)),
      ).toStrictEqual([["meta", { property: "og:locale", content: ogLocale }]]);
    }
  });

  it("stay out of the sitemap in every language", () => {
    type Item = Parameters<typeof localizeSitemap>[1][number];

    const group = (page: string): Item[] => {
      const links = [
        { url: page, lang: "en" },
        { url: `de/${page}`, lang: "de" },
      ];

      return links.map(({ url }) => ({ url, links }));
    };

    expect(
      localizeSitemap(docsDir, [
        ...group("guide/old"),
        ...group("guide/moved"),
        ...group("guide/chat-ui"),
        { url: "guide/device" },
        ...group(""),
      ]).map(({ url, links = [] }) => [
        url,
        links.map((link) => `${link.lang} ${link.url}`),
      ]),
    ).toStrictEqual([
      ["de/guide/moved", []],
      ...["guide/chat-ui", "de/guide/chat-ui"].map((url) => [
        url,
        ["en guide/chat-ui", "de de/guide/chat-ui", "x-default guide/chat-ui"],
      ]),
      ["guide/device", []],
      ...["", "de/"].map((url) => [url, ["en ", "de de/", "x-default "]]),
    ]);
  });
});

describe("localizeFrontmatterLinks", () => {
  it("localizes nested links", () => {
    const frontmatter = {
      title: "/guide/chat-ui",
      hero: { actions: [{ link: "/guide/chat-ui" }, { link: "#install" }] },
    };

    localizeFrontmatterLinks(docsDir, "de/index.md", frontmatter);

    expect(frontmatter).toStrictEqual({
      title: "/guide/chat-ui",
      hero: { actions: [{ link: "/de/guide/chat-ui" }, { link: "#install" }] },
    });
  });
});

describe("localizeNavigation", () => {
  it("translates labels and marks only entries that fall back to English", () => {
    const [group, external] = localizeNavigation(docsDir, "de", GERMAN, [
      {
        text: "Guide",
        items: [
          { text: "Chat UI", link: "/guide/chat-ui" },
          { text: "Device Interface", link: "/guide/device" },
        ],
      },
      { text: "GitHub", link: "https://github.com/x" },
    ]);

    expect(group).toStrictEqual({
      text: "Anleitung",
      items: [
        { text: "Chat-Oberfläche", link: "/de/guide/chat-ui" },
        {
          text: `Geräteoberfläche<span class="english-only">&nbsp;<span class="english-only-badge" role="img" aria-label="${GERMAN.englishOnly}" title="${GERMAN.englishOnly}">EN</span></span>`,
          link: "/guide/device",
        },
      ],
    });
    expect(external?.text).toBe("GitHub");
  });
});

describe("languageTags", () => {
  const tagsFor = (locale: string, page: string): string[] =>
    languageTags("https://x.org", locale, pageVersions(docsDir, page)).map(
      ([, attrs]) => Object.values(attrs).join(" "),
    );

  it("lists every version of a translated page, English as the default", () => {
    const links = [
      "alternate en https://x.org/guide/chat-ui",
      "alternate de https://x.org/de/guide/chat-ui",
      "alternate x-default https://x.org/guide/chat-ui",
    ];

    expect(tagsFor("root", "guide/chat-ui")).toStrictEqual([
      "og:locale en_US",
      "og:locale:alternate de_DE",
      ...links,
    ]);
    expect(tagsFor("de", "guide/chat-ui")).toStrictEqual([
      "og:locale de_DE",
      "og:locale:alternate en_US",
      ...links,
    ]);
  });

  it("gives an untranslated page only its own og:locale", () => {
    expect(tagsFor("root", "guide/device")).toStrictEqual(["og:locale en_US"]);
  });
});
