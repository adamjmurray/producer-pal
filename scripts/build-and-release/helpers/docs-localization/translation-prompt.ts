// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { joinPage, type PageParts } from "./split-page.ts";

/** What one page's translation is made from. */
export interface TranslationInputs {
  /** The language's English name, such as "German". */
  language: string;
  source: PageParts;
  /** Shared terms, then the language's own. */
  glossary: string;
  keywords: string;
  /** The committed translation, with any corrections reviewers made. */
  current?: PageParts;
  /** Why the last reply for this page was refused, when asking again. */
  rejected?: string;
}

const RESPONSE_TAG = "translated_page";

/**
 * Build the translator's instructions.
 * @param language - The language's English name
 * @returns System prompt text
 */
export function translatorInstructions(language: string): string {
  return `You translate pages of the Producer Pal website from English into ${language}. Producer Pal is a free tool that connects AI to Ableton Live, and its readers make music.

Write natural, idiomatic ${language} that reads as if it was written in that language. Keep it as short and plain as the English. Never add, drop or soften a claim.

Use the glossary. In the title, the description and the headings, use the search keywords where they fit naturally. Keep the title under 60 characters and the description under 160 if you can.

Translate:
- Body text, headings, link texts, and the text inside HTML elements
- Frontmatter values a reader sees: titles, descriptions, taglines, button texts, details
- alt, title and aria-label attributes

Copy exactly, character for character:
- Code blocks, including their comments, and inline code
- Tool names (ppal-*), file names, paths, URLs and every link target, even one that points at an English page
- Frontmatter keys, and values that aren't text for a reader
- HTML and Vue tags with all their other attributes, HTML comments such as <!--@include: ...-->, and {{ ... }} expressions
- {#...} after a heading, if there is one

Keep the same structure: the same headings at the same levels, the same lists, blocks and blank lines.

Do not use en dashes, em dashes or other typographic dashes. Use a comma, a colon, parentheses, a period or a plain hyphen.

In the frontmatter, put double quotes around any value that contains a colon followed by a space.

If you get the current translation, start from it. People have corrected it by hand. Keep its wording wherever it still says what the English says, and change only what the English, the glossary or these rules now require.

A page with no frontmatter is a fragment that other pages include. Don't add frontmatter to it.

Reply with the whole page, frontmatter included, between <${RESPONSE_TAG}> and </${RESPONSE_TAG}>, and nothing else.`;
}

/**
 * Build the prompt for one page.
 * @param inputs - What the translation is made from
 * @returns User prompt text
 */
export function translationPrompt(inputs: TranslationInputs): string {
  const sections = [
    ["glossary", inputs.glossary],
    ["search_keywords", inputs.keywords],
    ["english_page", joinPage(inputs.source)],
  ];

  if (inputs.current != null) {
    sections.push(["current_translation", joinPage(inputs.current)]);
  }

  const request = `Translate the English page into ${inputs.language}.`;

  return [
    ...sections.map(([tag, text]) => `<${tag}>\n${text?.trim()}\n</${tag}>`),
    inputs.rejected == null
      ? request
      : `${request} Your last reply was rejected: ${inputs.rejected}\nFix that and reply again.`,
  ].join("\n\n");
}

/**
 * Pull the page out of the model's reply.
 * @param reply - The model's reply
 * @returns The translated page
 * @throws Error when the reply holds no complete page
 */
export function parseTranslationReply(reply: string): string {
  const match = new RegExp(
    `<${RESPONSE_TAG}>\\s*([\\S\\s]*?)\\s*</${RESPONSE_TAG}>`,
  ).exec(reply);

  if (match?.[1] == null) {
    throw new Error(
      `the reply has no complete <${RESPONSE_TAG}>: ${reply.slice(0, 200)}`,
    );
  }

  return match[1];
}
