// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

/**
 * A row of a two-column table. A row this doesn't match, such as one with an
 * escaped `|`, counts as ordinary text, so changing it makes every page due.
 */
const TERM_ROW = /^\s*\|([^|]*)\|([^|]*)\|\s*$/;
const SEPARATOR_ROW = /^\s*\|\s*:?-+:?\s*\|\s*:?-+:?\s*\|\s*$/;

/**
 * Reduce a glossary to what matters for one page, so that changing a term makes
 * only the pages that use it due. For the hash only: the model gets the whole
 * glossary.
 * @param glossary - The glossary's Markdown
 * @param english - The page's English text
 * @returns Every line outside the term tables, and the rows whose English term
 *   is in the page: in any case, with hyphens or spaces, or in a longer word
 */
export function glossaryForHash(glossary: string, english: string): string {
  const text = normalize(english);
  const lines = glossary.split("\n");

  return lines
    .flatMap((line, i) => {
      const [, term = "", translation = ""] = TERM_ROW.exec(line) ?? [];

      if (term === "") {
        return [line];
      }

      const isHeader = SEPARATOR_ROW.test(lines[i + 1] ?? "");

      if (isHeader || SEPARATOR_ROW.test(line)) {
        return [];
      }

      // Without padding, since a longer term makes the formatter pad every row.
      return text.includes(normalize(term.trim()))
        ? [`| ${term.trim()} | ${translation.trim()} |`]
        : [];
    })
    .join("\n");
}

/**
 * Make text and terms comparable: "open-source" is "open source", and a term can
 * be split by line wrapping, also inside a `>` quote.
 * @param markdown - Text or a term
 * @returns It in lower case, on one line, with single spaces for hyphens
 */
function normalize(markdown: string): string {
  return markdown
    .replaceAll(/\n[\s>]*/g, " ")
    .replaceAll(/[\s-]+/g, " ")
    .toLowerCase();
}
