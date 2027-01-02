// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

// Knowing the PPal Analyzer by name, for when the device can't be asked: users
// rename devices, so one on a track is asked instead.

import {
  normalizedName,
  pathSegments,
  sectionPrefixed,
  spacelessName,
  spelledName,
} from "#src/tools/device/create/helpers/browser-item-name.ts";

/** The PPal Analyzer device: its file, its name in Live's browser, and the `deviceName` that loads it. */
export const ANALYZER_NAME = "PPal Analyzer";

/** Its name in 2.7.0. That file may still be in a User Library, and still loads. */
export const OLD_ANALYZER_NAME = "PPal Listener";

const NAMES = [ANALYZER_NAME, OLD_ANALYZER_NAME].map(normalizedName);

/**
 * Whether a browser item is the analyzer, by the item's own name.
 * @param name - The item's name, with or without .amxd
 * @returns True for either name
 */
export function isAnalyzerItemName(name: string): boolean {
  return NAMES.includes(spelledName(name).replace(/\.amxd$/, ""));
}

/**
 * Whether a `deviceName` loads the analyzer, in any spelling the browser lookup
 * takes: a name with or without its spaces, or `<section>/<path>`, whose last
 * segment must match as spelled.
 * @param deviceName - One device name from a call
 * @returns True for either name
 */
export function namesAnalyzer(deviceName: string): boolean {
  const prefixed = sectionPrefixed(deviceName.trim());

  if (prefixed != null) {
    const leaf = pathSegments(prefixed.rest).at(-1) ?? "";

    return NAMES.includes(normalizedName(leaf));
  }

  const spaceless = spacelessName(normalizedName(deviceName));

  return NAMES.some((name) => spacelessName(name) === spaceless);
}
