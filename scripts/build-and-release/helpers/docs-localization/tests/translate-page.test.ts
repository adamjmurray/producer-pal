// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { createMarkdownRenderer, type MarkdownRenderer } from "vitepress";
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { findTaggedPages } from "../schedule/tagged-pages.ts";
import { type AskModel, translatePage } from "../translate-page.ts";
import { parseTranslationReply } from "../translation-prompt.ts";

const START =
  "---\ntitle: Hello\ntranslate: true\ndescription: A page.\n---\n\n## Go\n";

const REPLY = `<translated_page>
---
title: Hallo
description: Eine Seite.
---

## Los
</translated_page>`;

let md: MarkdownRenderer;
let docsDir: string;
const ask = vi.fn<AskModel>();
const format = vi.fn<(file: string) => void>();

beforeAll(async () => {
  md = await createMarkdownRenderer(import.meta.dirname);
});

beforeEach(() => {
  docsDir = mkdtempSync(path.join(tmpdir(), "docs-localization-"));
  writeDoc("guide/start.md", START);
  writeDoc(".vitepress/localization/glossary.md", "shared terms");
  writeDoc(".vitepress/localization/de/glossary.md", "track = Spur");
  writeDoc(".vitepress/localization/de/keywords.md", "KI");
  ask.mockResolvedValue(REPLY);
});

afterEach(() => {
  rmSync(docsDir, { recursive: true, force: true });
});

/**
 * @param file - Path under the test's docs folder
 * @param text - What to write there
 */
function writeDoc(file: string, text: string): void {
  const target = path.join(docsDir, file);

  mkdirSync(path.dirname(target), { recursive: true });
  writeFileSync(target, text);
}

/**
 * @param force - Whether to translate a current page anyway
 * @returns The file written, or null
 */
function translate(force = false): Promise<string | null> {
  return translatePage("guide/start", "de", {
    docsDir,
    md,
    ask,
    format,
    force,
  });
}

describe("translatePage", () => {
  it("writes the page with its hash, pinned anchors, and no translate tag", async () => {
    const file = await translate();

    expect(file).toBe(path.join(docsDir, "de/guide/start.md"));
    expect(readFileSync(String(file), "utf8")).toMatch(
      /^---\ntitle: Hallo\ndescription: Eine Seite\.\nsourceHash: "[\da-f]{16}"\n---\n\n## Los {#go}\n$/,
    );
  });

  it("asks once more when a reply is rejected, saying why", async () => {
    ask.mockResolvedValueOnce(REPLY.replace("## Los", "Los"));

    await expect(translate()).resolves.toContain(
      path.join("de/guide/start.md"),
    );
    expect(ask).toHaveBeenCalledTimes(2);
    expect(ask.mock.calls[0]?.[1]).not.toContain("rejected");
    expect(ask.mock.lastCall?.[1]).toContain("Your last reply was rejected");
    expect(ask.mock.lastCall?.[1]).toContain("headings");
  });

  it("asks once more when a reply has no page in it", async () => {
    ask.mockResolvedValueOnce("Hallo");

    await expect(translate()).resolves.toContain(
      path.join("de/guide/start.md"),
    );
    expect(ask.mock.lastCall?.[1]).toContain("no complete <translated_page>");
  });

  it("skips a current page unless forced, even after a reviewer edits it", async () => {
    const file = String(await translate());
    const edited = readFileSync(file, "utf8").replace("Hallo", "Servus");

    writeFileSync(file, edited);

    await expect(translate()).resolves.toBeNull();
    await expect(translate(true)).resolves.toBe(file);
    expect(ask).toHaveBeenCalledTimes(2);
    // The model gets the reviewer's wording to keep
    expect(ask.mock.lastCall?.[1]).toContain("Servus");
  });

  it.each([
    ["guide/start.md", REPLY.replace("## Los", "## Los\n\nMehr.")],
    [".vitepress/localization/de/keywords.md", REPLY],
  ])("translates again after %s changes", async (file, reply) => {
    await translate();
    writeDoc(
      file,
      readFileSync(path.join(docsDir, file), "utf8") + "\nMore.\n",
    );
    ask.mockResolvedValue(reply);

    await expect(translate()).resolves.not.toBeNull();
  });

  it("is due after a glossary term changes only if the page uses it", async () => {
    const glossary = ".vitepress/localization/de/glossary.md";
    const terms =
      "| English | German |\n| --- | --- |\n| Hello | Hallo |\n| scene | Szene |\n";

    writeDoc(glossary, terms);
    await translate();

    writeDoc(glossary, terms.replace("Szene", "Bild"));
    await expect(translate()).resolves.toBeNull();

    writeDoc(glossary, terms.replace("Hallo", "Servus"));
    await expect(translate()).resolves.not.toBeNull();
    // The model gets the terms the page doesn't use too
    expect(ask.mock.lastCall?.[1]).toContain("| scene | Szene |");
  });

  it("doesn't write a page that fails validation", async () => {
    ask.mockResolvedValue(REPLY.replace("## Los", "Los"));

    await expect(translate()).rejects.toThrow("headings: expected 1, got 0");
    expect(findTaggedPages(docsDir)).toStrictEqual(["guide/start"]);
    expect(() => readFileSync(path.join(docsDir, "de/guide/start.md"))).toThrow(
      "ENOENT",
    );
  });
});

describe("a failed run", () => {
  it("leaves the old page alone when formatting fails, so it stays due", async () => {
    const file = String(await translate());
    const before = readFileSync(file, "utf8");

    writeDoc("guide/start.md", `${START}\nMore.\n`);
    ask.mockResolvedValue(REPLY.replace("## Los", "## Los\n\nMehr."));
    format.mockImplementationOnce(() => {
      throw new Error("no formatter");
    });

    await expect(translate()).rejects.toThrow("no formatter");
    expect(readFileSync(file, "utf8")).toBe(before);
    expect(readdirSync(path.dirname(file))).toStrictEqual(["start.md"]);
    await expect(translate()).resolves.toBe(file);
  });

  it("finds a page that doesn't parse before asking the model", async () => {
    writeDoc("guide/start.md", `${START}\n## A {#a}\n\n## B {#a}\n`);

    await expect(translate()).rejects.toThrow("not unique");
    expect(ask).not.toHaveBeenCalled();
  });

  it("translates a page with a snippet", async () => {
    writeDoc("guide/start.md", `${START}\n<<< ../../examples/a.py\n`);
    ask.mockResolvedValue(
      REPLY.replace("## Los", "## Los\n\n<<< ../../examples/a.py"),
    );

    await expect(translate()).resolves.not.toBeNull();
  });
});

describe("a page with partials", () => {
  it("is refused before asking the model until they are translated", async () => {
    const partial = "de/_partials/tip.md";
    const include = "<!--@include: ../_partials/tip.md{1,2}-->";

    writeDoc(
      "guide/start.md",
      `---\ntitle: Hello\ndescription: A page.\n---\n\n## Go\n\n${include}\n`,
    );
    ask.mockResolvedValue(REPLY.replace("## Los", `## Los\n\n${include}`));

    await expect(translate()).rejects.toThrow(path.normalize(partial));
    expect(ask).not.toHaveBeenCalled();

    writeDoc(partial, "Tipp");
    await expect(translate()).resolves.not.toBeNull();
  });
});

describe("a partial", () => {
  const translatePartial = (): Promise<string | null> =>
    translatePage("_partials/tip", "de", {
      docsDir,
      md,
      ask,
      format,
      force: false,
    });

  beforeEach(() => {
    writeDoc("_partials/tip.md", "## Tip\n\nSave often.\n");
    ask.mockResolvedValue(
      "<translated_page>\n## Tipp\n\nSpeichere oft.\n</translated_page>",
    );
  });

  it("is written with a hash and nothing else in its frontmatter", async () => {
    const file = String(await translatePartial());

    expect(file).toBe(path.join(docsDir, "de/_partials/tip.md"));
    expect(readFileSync(file, "utf8")).toMatch(
      /^---\nsourceHash: "[\da-f]{16}"\n---\n\n## Tipp {#tip}\n\nSpeichere oft\.\n$/,
    );
    await expect(translatePartial()).resolves.toBeNull();
  });

  it("is due when translated by hand, and the model gets that wording", async () => {
    writeDoc("de/_partials/tip.md", "## Tipp\n\nSichere oft.\n");

    await expect(translatePartial()).resolves.not.toBeNull();
    expect(ask.mock.lastCall?.[1]).toContain("Sichere oft.");
    expect(ask.mock.lastCall?.[1]).not.toContain("---");
  });

  it("is due again when the English changes", async () => {
    await translatePartial();
    writeDoc("_partials/tip.md", "## Tip\n\nSave very often.\n");

    await expect(translatePartial()).resolves.not.toBeNull();
  });

  it("is refused when the model adds frontmatter", async () => {
    ask.mockResolvedValue(
      "<translated_page>\n---\ntitle: Tipp\n---\n\n## Tipp\n\nSpeichere oft.\n</translated_page>",
    );

    await expect(translatePartial()).rejects.toThrow("frontmatter keys");
  });
});

describe("findTaggedPages", () => {
  it("finds tagged English pages only", () => {
    writeDoc("index.md", "---\ntranslate: true\n---\n");
    writeDoc("untagged.md", "---\ntitle: No\n---\n");
    writeDoc("plain.md", "# No frontmatter\n");
    writeDoc("de/index.md", "---\ntranslate: true\n---\n");
    writeDoc("public/markdown/x.md", "---\ntranslate: true\n---\n");

    expect(findTaggedPages(docsDir)).toStrictEqual(["guide/start", "index"]);
  });
});

describe("parseTranslationReply", () => {
  it("ignores text around the page", () => {
    expect(parseTranslationReply(`Sure!\n${REPLY}\nDone.`)).toMatch(
      /^---\ntitle: Hallo[\S\s]*## Los$/,
    );
  });

  it("refuses a cut-off reply", () => {
    expect(() =>
      parseTranslationReply(REPLY.replace("</translated_page>", "")),
    ).toThrow("no complete");
  });
});
