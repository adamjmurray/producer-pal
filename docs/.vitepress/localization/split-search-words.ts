// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

/**
 * Split text into the words the site search indexes and looks up. Japanese has
 * no spaces between words, so splitting on spaces and punctuation alone leaves
 * whole phrases as one word, and only a query for a phrase's start finds it.
 *
 * VitePress copies this function's source into the page, so it must not use
 * anything outside its own body.
 * @param text - A page's text, or what the reader typed
 * @returns The words
 */
export function splitSearchWords(text: string): string[] {
  const japanese = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u;
  const segmenter = new Intl.Segmenter("ja", { granularity: "word" });

  // The first split is the search library's own, so other languages get the
  // words they always did.
  return text.split(/[\n\r\p{Z}\p{P}]+/u).flatMap((phrase) =>
    japanese.test(phrase)
      ? Array.from(segmenter.segment(phrase))
          .filter(({ isWordLike }) => isWordLike)
          .map(({ segment }) => segment)
      : [phrase],
  );
}
