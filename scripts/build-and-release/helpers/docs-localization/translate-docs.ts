#!/usr/bin/env node
// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

/**
 * Translates the docs pages tagged `translate: true`, and the GitHub README,
 * using a coding-agent CLI you are signed in to. See dev/process/docs-localization.md.
 */

import { execFileSync } from "node:child_process";
import path from "node:path";
import { Command } from "commander";
import { createMarkdownRenderer } from "vitepress";
import { runAgentCliOneShot } from "#evals/chat/agent-cli/agent-cli-one-shot.ts";
import { requireAgentCliTransport } from "#evals/chat/agent-cli/agent-cli-registry.ts";
import { parseModelArg } from "#evals/shared/parse-model-arg.ts";
import { errorMessage } from "#src/shared/error-message.ts";
import { TRANSLATED_LOCALES } from "../../../../docs/.vitepress/localization/locales.ts";
import { findIncludedPartials } from "./included-partials.ts";
import { findTaggedPages } from "./tagged-pages.ts";
import { type AskModel, translatePage } from "./translate-page.ts";
import { README_PAGE, translateReadme } from "./translate-readme.ts";

const PROJECT_ROOT = path.join(import.meta.dirname, "../../../..");
const DOCS_DIR = path.join(PROJECT_ROOT, "docs");
const DEFAULT_MODEL = "claude-code/opus";

interface TranslateOptions {
  lang?: string;
  model: string;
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

  // Partials first: a page is refused until the ones it includes exist.
  const units = [...findIncludedPartials(DOCS_DIR, docsPages), ...pages];

  for (const locale of locales) {
    for (const page of units) {
      const name = `${locale}/${page}`;

      try {
        const translate =
          page === README_PAGE
            ? translateReadme.bind(null, locale, PROJECT_ROOT)
            : translatePage.bind(null, page, locale);
        const file = await translate({
          docsDir: DOCS_DIR,
          md,
          ask,
          format: formatFile,
          force: options.force === true,
          onStart: () => console.log(`${name}: translating...`),
        });

        if (file == null) {
          console.log(`${name}: up to date`);
        } else {
          console.log(`${name}: wrote ${path.relative(PROJECT_ROOT, file)}`);
        }
      } catch (error) {
        console.error(`${name}: FAILED: ${errorMessage(error)}`);
        process.exitCode = 1;
      }
    }
  }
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

  return requested.length > 0 ? requested : available;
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
