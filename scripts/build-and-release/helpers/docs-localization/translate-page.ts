// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { existsSync } from "node:fs";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { type MarkdownRenderer } from "vitepress";
import { pageFile } from "../../../../docs/.vitepress/localization/localized-pages.ts";
import { ROOT_LOCALE } from "../../../../docs/.vitepress/localization/locales.ts";
import { pinHeadingIds } from "./pin-heading-ids.ts";
import { readPageStructure } from "./page-structure.ts";
import { computeSourceHash, readSourceHash } from "./source-hash.ts";
import { includeTargets } from "./included-partials.ts";
import { joinPage, splitFragment, splitPage } from "./split-page.ts";
import {
  parseTranslationReply,
  translationPrompt,
  translatorInstructions,
} from "./translation-prompt.ts";
import { validateTranslation } from "./validation/validate-translation.ts";

/** Sends one prompt to a model and returns its reply. */
export type AskModel = (
  instructions: string,
  prompt: string,
) => Promise<string>;

export interface TranslatePageOptions {
  docsDir: string;
  md: MarkdownRenderer;
  /** Translate even when nothing changed since the last time. */
  force: boolean;
  ask: AskModel;
  /** Formats a file in place. */
  format: (file: string) => void;
  /** Called before a model call, which can take minutes. */
  onStart?: () => void;
}

/**
 * Translate one page or partial into one language, unless the committed
 * translation is already current.
 * @param page - English page, like `guide/chat-ui` or `index`, or a partial,
 *   like `_partials/save-device`
 * @param locale - Locale key, which is also the folder under `docs/`
 * @param options - Docs folder, renderer, and how to reach the model
 * @returns The file written, or null when it was current
 * @throws Error listing every problem when the reply isn't safe to write
 */
export async function translatePage(
  page: string,
  locale: string,
  options: TranslatePageOptions,
): Promise<string | null> {
  const { docsDir, md } = options;
  const promptDir = path.join(docsDir, ".vitepress/localization");

  const english = await read(path.join(docsDir, pageFile(ROOT_LOCALE, page)));
  // Only a partial has no frontmatter: a page carries its tag there.
  const split = english.startsWith("---\n") ? splitPage : splitFragment;
  const source = split(english);
  const [shared, glossary, keywords] = await Promise.all([
    read(path.join(promptDir, "glossary.md")),
    read(path.join(promptDir, locale, "glossary.md")),
    read(path.join(promptDir, locale, "keywords.md")),
  ]);
  const language = languageName(locale);
  const instructions = translatorInstructions(language);
  const hash = computeSourceHash([
    joinPage(source),
    shared,
    glossary,
    keywords,
    instructions,
  ]);

  const outputFile = path.join(docsDir, pageFile(locale, page));
  const current = existsSync(outputFile) ? await read(outputFile) : null;

  if (!options.force && current != null && readSourceHash(current) === hash) {
    return null;
  }

  assertPartialsExist(source.body, path.dirname(outputFile));
  // Fails on a page the checks can't read, before paying for a translation.
  readPageStructure(md, source.body);
  options.onStart?.();

  const reply = await options.ask(
    instructions,
    translationPrompt({
      language,
      source,
      glossary: `${shared}\n${glossary}`,
      keywords,
      ...(current != null ? { current: split(current) } : {}),
    }),
  );
  const translation = split(`${parseTranslationReply(reply)}\n`);
  const problems = validateTranslation(md, source, translation);

  if (problems.length > 0) {
    const list = problems.map((problem) => `  - ${problem}`).join("\n");

    throw new Error(
      `the translation broke the page, so it was not written:\n${list}`,
    );
  }

  await writeFormatted(
    outputFile,
    joinPage(pinHeadingIds(md, source, translation), hash),
    options.format,
  );

  return outputFile;
}

/**
 * Write a page in one step, so a failure can't leave a half-finished page whose
 * hash says it is up to date.
 * @param file - Where the page goes
 * @param text - The page
 * @param format - Formats a file in place
 */
async function writeFormatted(
  file: string,
  text: string,
  format: TranslatePageOptions["format"],
): Promise<void> {
  const draft = file.replace(/\.md$/, ".draft.md");

  await mkdir(path.dirname(file), { recursive: true });

  try {
    await writeFile(draft, text);
    format(draft);
    await rename(draft, file);
  } finally {
    await rm(draft, { force: true });
  }
}

/**
 * Refuse a page whose partials have no translated copy, since it would be
 * published with those sections missing.
 * @param body - The English page's body
 * @param outputDir - Folder the translated page goes in
 * @throws Error naming the missing files
 */
function assertPartialsExist(body: string, outputDir: string): void {
  const missing = includeTargets(body)
    .map((file) => path.resolve(outputDir, file))
    .filter((file) => !existsSync(file));

  if (missing.length > 0) {
    throw new Error(`translate these partials first: ${missing.join(", ")}`);
  }
}

/**
 * @param file - Absolute path
 * @returns The file's text
 */
function read(file: string): Promise<string> {
  return readFile(file, "utf8");
}

/**
 * @param locale - Locale key
 * @returns The language's English name, such as "German"
 */
function languageName(locale: string): string {
  return (
    new Intl.DisplayNames(["en"], { type: "language" }).of(locale) ?? locale
  );
}
