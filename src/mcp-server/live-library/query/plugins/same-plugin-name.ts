// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { pathSegment } from "../../reconstruct-path.ts";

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
 * A name with its spaces removed, for matching a name typed with a space Live's
 * name doesn't have ("Valhalla Supermassive" for "ValhallaSupermassive"), or
 * without one it does. Only a fallback: a name that matches as spelled wins.
 * @param name - A name, already folded for comparing
 * @returns It without whitespace
 */
export function spacelessName(name: string): string {
  return name.replaceAll(/\s+/g, "");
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
