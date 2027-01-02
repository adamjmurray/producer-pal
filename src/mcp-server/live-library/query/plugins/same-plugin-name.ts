// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import {
  pathSegment,
  spacelessName,
} from "#src/tools/device/create/helpers/browser-item-name.ts";

/**
 * @param a - A plug-in name
 * @param b - Another
 * @returns Whether they are the same name, ignoring case and outer spaces;
 *   a "/" in a name may be written ":", as a browser path writes it
 */
export function samePluginName(a: string, b: string): boolean {
  return fold(a) === fold(b);
}

/**
 * @param name - A plug-in name
 * @returns It as names are compared when spaces are ignored: folded as
 *   `samePluginName` folds it, without whitespace
 */
export function spacelessPluginName(name: string): string {
  return spacelessName(fold(name));
}

/**
 * @param name - A plug-in name
 * @returns The name in the form names are compared in
 */
function fold(name: string): string {
  return pathSegment(name.normalize("NFC").trim().toLowerCase());
}
