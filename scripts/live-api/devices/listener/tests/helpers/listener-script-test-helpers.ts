// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { readFileSync } from "node:fs";
import { join } from "node:path";

/** The device script. */
export const code = readFileSync(
  join(
    import.meta.dirname,
    "../../../../../../max-for-live-device/listener/listener.js",
  ),
  "utf8",
);

/**
 * @param name - A numeric constant declared in listener.js
 * @returns Its value
 */
export function constant(name: string): number {
  const match = new RegExp(`^const ${name} = (\\d+);`, "m").exec(code);

  if (match == null) {
    throw new Error(`listener.js has no const ${name}`);
  }

  return Number(match[1]);
}
