// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { createMarkdownRenderer, type MarkdownRenderer } from "vitepress";
import { beforeAll, describe, expect, it } from "vitest";
import { pinHeadingIds } from "../pin-heading-ids.ts";
import { type PageParts } from "../split-page.ts";
import { validateTranslation } from "../validation/validate-translation.ts";

const ENGLISH: PageParts = {
  frontmatter: `title: Clips
description: Edit clips.
hero:
  actions:
    - text: Guide
      link: /guide`,
  body: `# Clips

Use \`ppal-read-clip\` and [read more](/guide#clips). ![A clip](/img/clip.png)

<p class="note" title="Tip">Version {{ $frontmatter.version }}</p>

<!--@include: ./_partials/tip.md-->

## Try it

\`\`\`bash
npm test # run it
\`\`\``,
};

const GERMAN: PageParts = {
  frontmatter: `title: Clips
description: Clips bearbeiten.
hero:
  actions:
    - text: Anleitung
      link: /guide`,
  body: `# Clips

[Lies mehr](/guide#clips) und nutze \`ppal-read-clip\`. ![Ein Clip](/img/clip.png)

<p class="note" title="Tipp">Version {{ $frontmatter.version }}</p>

<!--@include: ./_partials/tip.md-->

## Probier es aus

\`\`\`bash
npm test # run it
\`\`\``,
};

let md: MarkdownRenderer;

beforeAll(async () => {
  md = await createMarkdownRenderer(import.meta.dirname);
});

/**
 * Validate the German page after one edit.
 * @param part - Which part to edit
 * @param from - Text to replace
 * @param to - Replacement
 * @returns The problems found
 */
function problemsAfter(
  part: keyof PageParts,
  from: string,
  to: string,
): string[] {
  expect(GERMAN[part]).toContain(from);

  return validateTranslation(md, ENGLISH, {
    ...GERMAN,
    [part]: GERMAN[part].replace(from, to),
  });
}

describe("validateTranslation", () => {
  it("accepts a translation that changed only text and word order", () => {
    expect(validateTranslation(md, ENGLISH, GERMAN)).toStrictEqual([]);
  });

  it.each([
    [
      "a changed code block",
      "# run it",
      "# ausführen",
      "code blocks: number 1",
    ],
    ["changed inline code", "`ppal-read-clip`", "`lese-clip`", "inline code"],
    ["a changed link", "(/guide#clips)", "(/de/guide)", "link targets"],
    ["a changed image", "/img/clip.png", "/img/x.png", "link targets"],
    ["a changed attribute", 'class="note"', 'class="notiz"', "tags"],
    ["a dropped tag", "</p>", "", 'tags: missing "</p>"'],
    ["a changed include", "tip.md", "tipp.md", "comments"],
    ["a changed expression", "$frontmatter.version", "version", "expressions"],
    ["a changed heading level", "## Probier", "### Probier", "headings"],
    ["a dropped heading", "## Probier", "Probier", "headings: expected 2"],
  ])("reports %s", (_name, from, to, problem) => {
    expect(problemsAfter("body", from, to).join("\n")).toContain(problem);
  });

  it.each([
    ["a renamed key", "title:", "titel:", 'missing "title"'],
    ["a dropped key", "description: Clips bearbeiten.\n", "", "description"],
    ["a changed link", "/guide", "/de/guide", "hero.actions.0.link changed"],
    ["broken YAML", "Clips bearbeiten.", "Clips: jetzt", "not valid YAML"],
    [
      "an untranslated description",
      "Clips bearbeiten.",
      "Edit clips.",
      "still in English",
    ],
  ])("reports %s in the frontmatter", (_name, from, to, problem) => {
    expect(problemsAfter("frontmatter", from, to).join("\n")).toContain(
      problem,
    );
  });

  it("reports a body handed back in English", () => {
    expect(
      validateTranslation(md, ENGLISH, { ...GERMAN, body: ENGLISH.body }),
    ).toStrictEqual(["the body is still in English"]);
  });

  it("reports bold markers that show as text, as after Japanese punctuation", () => {
    const english = { frontmatter: "", body: "**Recommended.** Use it.\n" };
    const stray = {
      frontmatter: "",
      body: "**おすすめです。**今すぐ使えます。\n",
    };
    const bold = {
      frontmatter: "",
      body: "**おすすめです**。今すぐ使えます。\n",
    };

    expect(validateTranslation(md, english, stray).join("\n")).toContain(
      "bold markers show as text",
    );
    expect(validateTranslation(md, english, bold)).toStrictEqual([]);
  });

  it("accepts a partial made only of includes, which has nothing to translate", () => {
    const includes = {
      frontmatter: "",
      body: "<!--@include: ./a.md-->\n\n<!--@include: ./b.md-->\n",
    };

    expect(validateTranslation(md, includes, includes)).toStrictEqual([]);
  });
});

describe("validateTranslation block structure", () => {
  const english = `Intro.

First.

Second.

- one
- two

| a | b |
| - | - |
| 1 | 2 |

::: warning Careful
Inside.
:::

After.

> [!NOTE]
> Noted.

::: tip
Last.
:::`;
  const german = `Einleitung.

Erstens.

Zweitens.

- eins
- zwei

| a | b |
| - | - |
| 1 | 2 |

::: warning Vorsicht
Innen.
:::

Danach.

> [!NOTE]
> Notiert.

::: tip
Letztes.
:::`;
  const validate = (body: string): string[] =>
    validateTranslation(md, { ...ENGLISH, body: english }, { ...GERMAN, body });

  it("accepts the same blocks", () => {
    expect(validate(german)).toStrictEqual([]);
  });

  it("reports an empty body", () => {
    expect(validate("").join()).toContain("blocks: expected");
  });

  it.each([
    ["dropped paragraphs", "Erstens.\n\nZweitens.\n\n", ""],
    ["a dropped list item", "- zwei\n", ""],
    ["a dropped table row", "| 1 | 2 |\n", ""],
    ["an emptied table cell", "| 1 | 2 |", "| 1 |   |"],
    [
      "a dropped table column",
      "| a | b |\n| - | - |\n| 1 | 2 |",
      "| a |\n| - |\n| 1 |",
    ],
    ["a dropped container", "::: warning Vorsicht\nInnen.\n:::", "Innen."],
    ["a retyped container", "::: warning", "::: tip"],
    ["a translated container name", "::: warning", "::: warnung"],
    ["an unclosed container", "Innen.\n:::", "Innen."],
    ["an unclosed container at the end", "Letztes.\n:::", "Letztes."],
    ["a translated alert type", "[!NOTE]", "[!HINWEIS]"],
    ["a changed alert type", "[!NOTE]", "[!TIP]"],
  ])("reports %s", (_name, from, to) => {
    expect(german).toContain(from);
    expect(validate(german.replace(from, to))).not.toStrictEqual([]);
  });
});

describe("validateTranslation order", () => {
  const validate = (english: string, translated: string): string =>
    validateTranslation(
      md,
      { ...ENGLISH, body: english },
      { ...GERMAN, body: translated },
    ).join();

  it.each([
    [
      "links swapped between paragraphs",
      "See [a](/a).\n\nSee [b](/b).",
      "Siehe [a](/b).\n\nSiehe [b](/a).",
    ],
    [
      "inline code swapped between list items",
      "- `x` one\n- `y` two",
      "- `y` eins\n- `x` zwei",
    ],
    [
      "swapped includes",
      "<!--@include: ./a.md-->\n\nText.\n\n<!--@include: ./b.md-->",
      "<!--@include: ./b.md-->\n\nWorte.\n\n<!--@include: ./a.md-->",
    ],
    [
      "links swapped between HTML paragraphs",
      '<p><a href="/a">a</a></p>\n<p><a href="/b">b</a></p>',
      '<p><a href="/b">A</a></p>\n<p><a href="/a">B</a></p>',
    ],
    [
      "swapped HTML blocks",
      '<div class="a">a</div>\n<div class="b">b</div>',
      '<div class="b">A</div>\n<div class="a">B</div>',
    ],
  ])("reports %s", (_name, english, translated) => {
    expect(validate(english, translated)).toContain("order");
  });

  it("allows a different word order within a sentence", () => {
    expect(
      validate(
        '<p>Use <a href="/a">a</a> with <strong>b</strong>.</p>\n\nUse `x` and [y](/y).',
        '<p><strong>B</strong> mit <a href="/a">a</a>.</p>\n\n[Y](/y) und `x`.',
      ),
    ).toBe("");
  });

  it("compares how far up a snippet path goes", () => {
    expect(
      validate("<<< ../../a.py\n\nText.", "<<< ../a.py\n\nWorte."),
    ).toContain("code blocks");
  });

  it("compares snippet paths", () => {
    expect(validate("<<< ../a.py\n\nText.", "<<< ../a.py\n\nWorte.")).toBe("");
    expect(validate("<<< ../a.py\n\nText.", "<<< ../b.py\n\nWorte.")).toContain(
      "code blocks",
    );
  });
});

describe("validateTranslation emptied text", () => {
  const validate = (english: string, translated: string): string[] =>
    validateTranslation(
      md,
      { ...ENGLISH, body: `Hello.\n\n${english}` },
      { ...GERMAN, body: `Hallo.\n\n${translated}` },
    );
  const CARD = `<div>
<a class="x" href="/a"><span>Download</span></a>
<a class="y" href="/b">Guide</a>
</div>`;

  it.each([
    ["an HTML paragraph", "<p>Hello there</p>", "<p></p>"],
    ["an HTML block", "<div>\nText\n</div>", "<div>\n</div>"],
    ["text after a comment", "<!-- a -->\ntext", "<!-- a -->"],
    ["one of several HTML links", CARD, CARD.replace("Guide", "")],
    ["HTML in a sentence", "Press <kbd>x</kbd> now.", "Drücke <kbd></kbd> x."],
    ["a link", "See [this](/g).", "Siehe [](/g)."],
    ["an image alt", "See ![this](/a.png).", "Siehe ![](/a.png)."],
    ["an alt attribute", '<img alt="A" src="/a">', '<img alt="" src="/a">'],
  ])("reports %s", (_name, english, translated) => {
    expect(validate(english, translated)).not.toStrictEqual([]);
  });

  it("accepts text that stays, and text that was never there", () => {
    expect(
      validate(CARD, CARD.replace("Download", "Laden").replace("Guide", "Los")),
    ).toStrictEqual([]);
    expect(
      validate(
        '<p>Use <a href="/a">a</a> with <b>b</b>.</p>\n\n![](/a.png)',
        '<p>Mit <b>b</b> das <a href="/a">a</a> nutzen.</p>\n\n![](/a.png)',
      ),
    ).toStrictEqual([]);
  });

  it("compares a component alone on its line", () => {
    expect(validate("<Foo :x='1'/>", "<Foo :x='1'/>")).toStrictEqual([]);
    expect(validate("<Foo :x='1'/>", "<Foo :x='2'/>").join()).toContain("tags");
  });
});

describe("validateTranslation frontmatter values", () => {
  const english = `title: Clips
titleTemplate: Clips page
description: Edit clips.
outline: deep
head:
  - - meta
    - name: robots
      content: noindex
  - - meta
    - name: keywords
      content: clips, ai
  - - meta
    - property: og:description
      content: Edit.
  - - meta
    - http-equiv: refresh
      content: 0; url=/clips
  - - link
    - rel: canonical
      href: https://producer-pal.org/clips
      title: Fixed`;
  const german = english
    .replace("Edit clips.", "Clips bearbeiten.")
    .replace("clips, ai", "Clips, KI")
    .replace("Edit.", "Bearbeiten.");
  const validate = (frontmatter: string): string[] =>
    validateTranslation(
      md,
      { ...ENGLISH, frontmatter: english },
      { ...GERMAN, frontmatter },
    );

  it("lets only text for a reader change", () => {
    expect(validate(german)).toStrictEqual([]);
  });

  it.each([
    ["title: Clips", "title:"],
    ["title: Clips", 'title: ""'],
    ["Clips bearbeiten.", '" "'],
    ["Clips, KI", '""'],
    ["titleTemplate: Clips page", "titleTemplate: Clips-Seite"],
    ["outline: deep", "outline: tief"],
    ["name: robots", "name: Roboter"],
    ["noindex", "nicht indexieren"],
    ["0; url=/clips", "0; url=/de/clips"],
    ["producer-pal.org/clips", "producer-pal.org/de/clips"],
    ["title: Fixed", "title: Fest"],
  ])("reports %s becoming %s", (from, to) => {
    expect(german).toContain(from);
    expect(validate(german.replace(from, to))).toHaveLength(1);
  });

  it("doesn't blame the frontmatter for a Markdown error", () => {
    const [problem] = validateTranslation(md, ENGLISH, {
      ...GERMAN,
      body: "# A {#a}\n\n# B {#a}",
    });

    expect(problem).toContain("Markdown");
    expect(problem).not.toContain("YAML");
  });
});

describe("pinHeadingIds", () => {
  it("gives translated headings their English anchors", () => {
    const { body } = pinHeadingIds(md, ENGLISH, GERMAN);

    expect(body).toContain("# Clips {#clips}\n");
    expect(body).toContain("## Probier es aus {#try-it}\n");
  });

  it("replaces an anchor that is already there, and still validates", () => {
    const stale = {
      ...GERMAN,
      body: GERMAN.body.replace("es aus", "es aus {#old}"),
    };
    const pinned = pinHeadingIds(md, ENGLISH, stale);

    expect(pinned.body).toContain("## Probier es aus {#try-it}\n");
    expect(validateTranslation(md, ENGLISH, pinned)).toStrictEqual([]);
  });

  it("handles closing hashes and underlined headings", () => {
    const page = (body: string): PageParts => ({ ...ENGLISH, body });
    const { body } = pinHeadingIds(
      md,
      page("## One ##\n\nTwo\n===\n\n## Three"),
      page("## Eins ##\n\nZwei\nzwei\n===\n\n## Drei {#x} ##"),
    );

    expect(body).toBe(
      "## Eins {#one}\n\nZwei\nzwei {#two}\n===\n\n## Drei {#three}",
    );
  });
});
