// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

/**
 * Compare items that must match one to one, in order.
 * @param label - What the items are
 * @param english - The English page's
 * @param translated - The translation's
 * @returns The first difference, if any
 */
export function compareInOrder(
  label: string,
  english: string[],
  translated: string[],
): string[] {
  const length = Math.max(english.length, translated.length);

  for (let i = 0; i < length; i++) {
    if (english[i] !== translated[i]) {
      const counts =
        english.length === translated.length
          ? ""
          : `expected ${english.length}, got ${translated.length}; `;

      return [
        `${label}: ${counts}number ${i + 1} differs: expected ${show(english[i])}, got ${show(translated[i])}`,
      ];
    }
  }

  return [];
}

/**
 * Compare items that must all be there, in any order.
 * @param label - What the items are
 * @param english - The English page's
 * @param translated - The translation's
 * @returns A message per missing or extra item
 */
export function compareAsSet(
  label: string,
  english: string[],
  translated: string[],
): string[] {
  const extra = [...translated];
  const problems: string[] = [];

  for (const item of english) {
    const index = extra.indexOf(item);

    if (index === -1) {
      problems.push(`${label}: missing ${show(item)}`);
    } else {
      extra.splice(index, 1);
    }
  }

  return [
    ...problems,
    ...extra.map((item) => `${label}: unexpected ${show(item)}`),
  ];
}

/**
 * @param item - An item, or undefined past the end of a list
 * @returns How to print it
 */
function show(item: string | undefined): string {
  return item == null ? "nothing" : JSON.stringify(item);
}
