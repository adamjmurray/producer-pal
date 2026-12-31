#!/usr/bin/env node
// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

/**
 * Translates the docs pages tagged `translate: true`, and the GitHub README,
 * using a coding-agent CLI you are signed in to. See dev/process/docs-localization.md.
 */

import { execFileSync } from "node:child_process";
import path from "node:path";
import { Command, InvalidArgumentError } from "commander";
import { createMarkdownRenderer } from "vitepress";
import { runAgentCliOneShot } from "#evals/chat/agent-cli/agent-cli-one-shot.ts";
import { requireAgentCliTransport } from "#evals/chat/agent-cli/agent-cli-registry.ts";
import { parseModelArg } from "#evals/shared/parse-model-arg.ts";
import { errorMessage } from "#src/shared/error-message.ts";
import { TRANSLATED_LOCALES } from "../../../../docs/.vitepress/localization/locales.ts";
import { findIncludedPartials } from "./schedule/included-partials.ts";
import { runInStages } from "./schedule/run-in-stages.ts";
import { findTaggedPages } from "./schedule/tagged-pages.ts";
import {
  type AskModel,
  translatePage,
  type TranslatePageOptions,
} from "./translate-page.ts";
import { README_PAGE, translateReadme } from "./translate-readme.ts";

const PROJECT_ROOT = path.join(import.meta.dirname, "../../../..");
const DOCS_DIR = path.join(PROJECT_ROOT, "docs");
const DEFAULT_MODEL = "claude-code/opus";
const DEFAULT_CONCURRENCY = 4;

interface TranslateOptions {
  lang?: string;
  model: string;
  concurrency: number;
  force?: boolean;
}

const program = new Command();

program
  .name("docs:translate")
  .description(
    "Translate the docs pages tagged `translate: true`, and the README",
  )
  .argument("[pages...]", "Only these, like index, guide/chat-ui or README")
  .option("-l, --lang <code>", "Only this language, like de")
  .option(
    "-m, --model <provider/model>",
    "Agent CLI and model, like claude-code/sonnet or codex-code/sol",
    DEFAULT_MODEL,
  )
  .option(
    "-c, --concurrency <n>",
    "How many translations to run at once",
    parseConcurrency,
    DEFAULT_CONCURRENCY,
  )
  .option("-f, --force", "Translate even when nothing changed")
  .action(translateDocs);

await program.parseAsync();

/**
 * Translate every selected page, and the partials it includes, into every
 * selected language. A failed page is reported and doesn't stop the others.
 * @param pageArgs - Pages named on the command line; empty for all
 * @param options - Command line options
 */
async function translateDocs(
  pageArgs: string[],
  options: TranslateOptions,
): Promise<void> {
  const pages = selectFrom(
    "page tagged `translate: true`",
    [...findTaggedPages(DOCS_DIR), README_PAGE],
    pageArgs.map((page) => page.replace(/^docs\//, "").replace(/\.md$/, "")),
  );
  const docsPages = pages.filter((page) => page !== README_PAGE);
  const locales = selectFrom(
    "language",
    Object.keys(TRANSLATED_LOCALES),
    options.lang == null ? [] : [options.lang],
  );
  const ask = createAsk(options.model);
  const md = await createMarkdownRenderer(DOCS_DIR);

  // A page is refused until the partials it includes exist. The README goes
  // last, since its links lead to the translated pages that exist by then.
  const stages = [
    ...findIncludedPartials(DOCS_DIR, docsPages),
    docsPages,
    pages.filter((page) => page === README_PAGE),
  ].map((stage) =>
    locales.flatMap((locale) => stage.map((page) => ({ locale, page }))),
  );

  await runInStages(
    stages,
    options.concurrency,
    ({ locale, page }) =>
      translateOne(page, locale, {
        docsDir: DOCS_DIR,
        md,
        ask,
        format: formatFile,
        force: options.force === true,
        onStart: () => console.log(`${locale}/${page}: translating...`),
      }),
    ({ locale, page }, error) => {
      console.error(`${locale}/${page}: FAILED: ${errorMessage(error)}`);
      process.exitCode = 1;
    },
  );
}

/**
 * Translate one page, partial or the README into one language, and say how it
 * went.
 * @param page - Page name
 * @param locale - Locale key
 * @param options - Docs folder, renderer, and how to reach the model
 */
async function translateOne(
  page: string,
  locale: string,
  options: TranslatePageOptions,
): Promise<void> {
  const file =
    page === README_PAGE
      ? await translateReadme(locale, PROJECT_ROOT, options)
      : await translatePage(page, locale, options);
  const result =
    file == null ? "up to date" : `wrote ${path.relative(PROJECT_ROOT, file)}`;

  console.log(`${locale}/${page}: ${result}`);
}

/**
 * @param value - The `--concurrency` text
 * @returns How many translations to run at once
 * @throws InvalidArgumentError when it isn't a positive whole number
 */
function parseConcurrency(value: string): number {
  const concurrency = Number(value);

  if (!Number.isSafeInteger(concurrency) || concurrency < 1) {
    throw new InvalidArgumentError("must be a positive whole number");
  }

  return concurrency;
}

/**
 * Narrow a list to what the command line asked for.
 * @param label - What the items are, for the error message
 * @param available - Everything there is
 * @param requested - What was asked for; empty for everything
 * @returns The selected items
 */
function selectFrom(
  label: string,
  available: string[],
  requested: string[],
): string[] {
  const unknown = requested.find((item) => !available.includes(item));

  if (unknown != null) {
    program.error(
      `"${unknown}" is not a ${label}. Available: ${available.join(", ")}`,
    );
  }

  // Without repeats, so two runs never write the same file at once.
  return requested.length > 0 ? [...new Set(requested)] : available;
}

/**
 * Connect to the chosen agent CLI. Providers that bill per call are refused.
 * @param modelArg - `provider/model`, as the evals take it
 * @returns Function that sends one prompt and returns the reply
 */
function createAsk(modelArg: string): AskModel {
  try {
    const { provider, model } = parseModelArg(modelArg);
    const transport = requireAgentCliTransport(provider);

    return (instructions, prompt) =>
      runAgentCliOneShot(transport, { instructions, prompt, model });
  } catch (error) {
    return program.error(errorMessage(error));
  }
}

/**
 * Format a file the way `npm run format` would, so it passes `npm run check`.
 * @param file - Absolute path
 */
function formatFile(file: string): void {
  execFileSync(
    process.execPath,
    [path.join(PROJECT_ROOT, "node_modules/oxfmt/bin/oxfmt"), "--write", file],
    { cwd: PROJECT_ROOT, stdio: "pipe" },
  );
}
