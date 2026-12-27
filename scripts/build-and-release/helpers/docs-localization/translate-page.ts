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
import {
  joinPage,
  type PageParts,
  splitFragment,
  splitPage,
} from "./split-page.ts";
import {
  parseTranslationReply,
  type TranslationInputs,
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

  const inputs = {
    language,
    source,
    glossary: `${shared}\n${glossary}`,
    keywords,
    ...(current != null ? { current: split(current) } : {}),
  };
  let translation = await requestTranslation(
    options,
    split,
    instructions,
    inputs,
  );

  // Most rejected replies are a slip the model fixes when told, such as an
  // unquoted colon in the frontmatter. So ask once more before giving up.
  if (typeof translation === "string") {
    translation = await requestTranslation(options, split, instructions, {
      ...inputs,
      rejected: translation,
    });
  }

  if (typeof translation === "string") {
    throw new Error(translation);
  }

  await writeFormatted(
    outputFile,
    joinPage(pinHeadingIds(md, source, translation), hash),
    options.format,
  );

  return outputFile;
}

/**
 * Ask the model for one translation and check it.
 * @param options - How to reach the model, and the renderer
 * @param split - Splits a page or a partial, whichever this is
 * @param instructions - The translator's instructions
 * @param inputs - What the translation is made from
 * @returns The translation, or why the reply can't be written
 */
async function requestTranslation(
  options: TranslatePageOptions,
  split: (source: string) => PageParts,
  instructions: string,
  inputs: TranslationInputs,
): Promise<PageParts | string> {
  const reply = await options.ask(instructions, translationPrompt(inputs));
  let translation: PageParts;

  try {
    translation = split(`${parseTranslationReply(reply)}\n`);
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }

  const problems = validateTranslation(options.md, inputs.source, translation);

  if (problems.length === 0) {
    return translation;
  }

  const list = problems.map((problem) => `  - ${problem}`).join("\n");

  return `the translation broke the page, so it was not written:\n${list}`;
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
