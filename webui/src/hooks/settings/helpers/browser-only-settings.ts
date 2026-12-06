// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// On another device the device refuses its own settings, so small model mode
// and notation become this browser's own. Every chat request carries both, so
// they still take effect. They follow the device until the first Save here.

import { isNotation, type Notation } from "#src/shared/notation";
import { isPageOnAnotherDevice } from "#webui/utils/mcp-url";
import { SMALL_MODEL_MODE_KEY } from "./chat-settings-storage";

const NOTATION_KEY = "producer_pal_notation";

/**
 * The notation saved in this browser, on another device only.
 * @returns The saved notation, or null on Live's computer or before a Save
 */
export function loadBrowserNotation(): Notation | null {
  if (!isPageOnAnotherDevice()) {
    return null;
  }

  const saved = localStorage.getItem(NOTATION_KEY);

  return isNotation(saved) ? saved : null;
}

/**
 * Saves the notation for this browser. Does nothing on Live's computer, where
 * the device holds it.
 * @param notation - The notation to keep
 */
export function saveBrowserNotation(notation: Notation): void {
  if (isPageOnAnotherDevice()) {
    localStorage.setItem(NOTATION_KEY, notation);
  }
}

/**
 * Picks the device value to copy into Settings: none once this browser keeps
 * its own.
 * @param deviceValue - The device's notation, or null while unknown
 * @returns The value to seed, or null to leave this browser's alone
 */
export function deviceNotationToSeed(
  deviceValue: Notation | null,
): Notation | null {
  return loadBrowserNotation() == null ? deviceValue : null;
}

/**
 * Whether this browser keeps its own small model mode: on another device, once
 * Settings were saved there.
 * @returns True when the device's value must not overwrite this browser's
 */
export function browserOwnsSmallModelMode(): boolean {
  return (
    isPageOnAnotherDevice() &&
    localStorage.getItem(SMALL_MODEL_MODE_KEY) != null
  );
}
