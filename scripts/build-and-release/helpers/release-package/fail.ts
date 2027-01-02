// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

/**
 * Prints a failure and exits.
 * @param lines - The first line is the headline; the rest are indented detail
 * @returns Never — the process exits
 */
export function fail(...lines: string[]): never {
  console.error(`\n❌ ${lines[0]}`);

  for (const line of lines.slice(1)) {
    console.error(`   ${line}`);
  }

  console.error("");
  process.exit(1);
}
