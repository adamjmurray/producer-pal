// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import {
  existsSync,
  mkdirSync,
  mkdtempSync,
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
import {
  ROOT_LOCALE,
  TRANSLATED_LOCALES,
} from "../../../../../docs/.vitepress/localization/locales.ts";
import { type AskModel } from "../translate-page.ts";
import {
  localizeReadme,
  readmeLanguageLinks,
  translateReadme,
} from "../translate-readme.ts";

const PROJECT_ROOT = path.join(import.meta.dirname, "../../../../..");

const ENGLISH = `# Producer Pal

${readmeLanguageLinks(ROOT_LOCALE)}

## Install

See the [guide](https://producer-pal.org/installation), the
[site](https://producer-pal.org) and [support](https://producer-pal.org/support#costs).

<img src="./assets/shot.png" alt="Screenshot">

[License](./LICENSE)
`;

const REPLY = `<translated_page>
# Producer Pal

<!-- languages --><!-- /languages -->

## Installieren

Siehe die [Anleitung](https://producer-pal.org/installation), die
[Website](https://producer-pal.org) und den [Support](https://producer-pal.org/support#costs).

<img src="./assets/shot.png" alt="Bildschirmfoto">

[Lizenz](./LICENSE)
</translated_page>`;

let md: MarkdownRenderer;
let root: string;
const ask = vi.fn<AskModel>();

beforeAll(async () => {
  md = await createMarkdownRenderer(import.meta.dirname);
});

beforeEach(() => {
  root = mkdtempSync(path.join(tmpdir(), "readme-localization-"));
  write("README.md", ENGLISH);
  write("docs/index.md", "# Home\n");
  write("docs/de/index.md", "# Start\n");
  write("docs/de/installation.md", "# Installation\n");
  write("docs/.vitepress/localization/glossary.md", "shared terms");
  write("docs/.vitepress/localization/de/glossary.md", "track = Spur");
  write("docs/.vitepress/localization/de/keywords.md", "KI");
  ask.mockResolvedValue(REPLY);
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

describe("translateReadme", () => {
  it("writes the README with its links pointed at the right places", async () => {
    const file = await translate();

    expect(file).toBe(path.join(root, "readme/README.de.md"));

    const text = readFileSync(String(file), "utf8");

    expect(text).toContain("## Installieren\n");
    expect(text).toContain("(https://producer-pal.org/de/installation)");
    expect(text).toContain("[Website](https://producer-pal.org/de/)");
    // No German support page, so the link stays on the English one.
    expect(text).toContain("(https://producer-pal.org/support#costs)");
    expect(text).toContain('src="../assets/shot.png"');
    expect(text).toContain("[Lizenz](../LICENSE)");
    expect(text).toContain(readmeLanguageLinks("de"));
    // GitHub would show frontmatter as a table.
    expect(text.startsWith("# Producer Pal")).toBe(true);
    expect(text).toMatch(/\n<!-- sourceHash: \w{16} -->\n$/);
  });

  it("sends the model the English README without the language list", async () => {
    await translate();

    const prompt = ask.mock.calls[0]?.[1];

    expect(prompt).toContain("<!-- languages --><!-- /languages -->");
    expect(prompt).not.toContain("README.de.md");
  });

  it("skips a README that is up to date, and passes it back when it isn't", async () => {
    await translate();

    expect(await translate()).toBeNull();
    expect(ask).toHaveBeenCalledTimes(1);

    write("README.md", ENGLISH.replace("See the", "Read the"));
    await translate();

    const prompt = ask.mock.calls[1]?.[1];

    expect(prompt).toContain("<current_translation>");
    expect(prompt).not.toContain("sourceHash");
  });

  it("is due after a glossary term changes only if the README uses it", async () => {
    const glossary = "docs/.vitepress/localization/glossary.md";
    const terms =
      "| English | Other |\n| --- | --- |\n| install | A |\n| scene | B |\n";

    write(glossary, terms);
    await translate();

    write(glossary, terms.replace("B", "C"));
    expect(await translate()).toBeNull();

    write(glossary, terms.replace("A", "C"));
    expect(await translate()).not.toBeNull();
  });

  it("refuses a reply that lost the language list", async () => {
    ask.mockResolvedValue(
      REPLY.replace("<!-- languages --><!-- /languages -->\n\n", ""),
    );

    await expect(translate()).rejects.toThrow("was not written");
    expect(existsSync(path.join(root, "readme/README.de.md"))).toBe(false);
  });
});

describe("readmeLanguageLinks", () => {
  it("is what the English README shows", () => {
    expect(
      readFileSync(path.join(PROJECT_ROOT, "README.md"), "utf8"),
    ).toContain(readmeLanguageLinks(ROOT_LOCALE));
  });

  it("links a translated README to the others beside it and the English one above", () => {
    const links = readmeLanguageLinks("de");

    expect(links).toContain("<b>Deutsch</b>");
    expect(links).toContain('<a href="../README.md">English</a>');
    expect(links).toContain('<a href="./README.fr.md">Français</a>');
  });

  it("is in every language's committed README", () => {
    for (const locale of Object.keys(TRANSLATED_LOCALES)) {
      const file = path.join(PROJECT_ROOT, `readme/README.${locale}.md`);

      expect(readFileSync(file, "utf8")).toContain(readmeLanguageLinks(locale));
    }
  });
});

describe("localizeReadme", () => {
  it("leaves links to other sites alone", () => {
    const body = "[Live](https://www.ableton.com/live/) and ./not-a-link";

    expect(localizeReadme(body, "de", path.join(root, "docs"))).toBe(body);
  });
});

function translate(): Promise<string | null> {
  return translateReadme("de", root, {
    docsDir: path.join(root, "docs"),
    md,
    ask,
    format: vi.fn<(file: string) => void>(),
    force: false,
  });
}

function write(file: string, text: string): void {
  const target = path.join(root, file);

  mkdirSync(path.dirname(target), { recursive: true });
  writeFileSync(target, text);
}
