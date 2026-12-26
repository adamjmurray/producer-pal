// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

const names = new Map([
  ["amp", "&"],
  ["quot", '"'],
  ["apos", "'"],
  ["lt", "<"],
  ["gt", ">"],
]);

/**
 * Decode names in STEAM indexes and Toontrack settings.
 * @param value - XML text or attribute
 * @returns The unescaped name
 */
export function decodeXml(value: string): string {
  return value.replaceAll(
    /&(amp|quot|apos|lt|gt|#\d{1,7});/g,
    (entity: string, code: string) => {
      const number = Number(code.slice(1));

      return (
        names.get(code) ??
        (number > 0 && number <= 0x10ffff
          ? String.fromCodePoint(number)
          : entity)
      );
    },
  );
}
