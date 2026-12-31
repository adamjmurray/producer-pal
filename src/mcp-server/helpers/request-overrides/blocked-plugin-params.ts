// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { nodeWarn } from "../../node-for-max-logger.ts";
import { readBlockedPluginParamsSetting } from "../config-store/global-settings-store.ts";

// Setting a hosted plug-in's param tries many values, and a preset button acts
// on each one: it skips through presets or changes favorites.
const DEFAULT_BLOCKED: readonly string[] = ["preset"];

let current = DEFAULT_BLOCKED;

/**
 * @returns Text that blocks a hosted plug-in's param from being set when its
 *   name contains it, ignoring case
 */
export function blockedPluginParams(): readonly string[] {
  return current;
}

/**
 * Load the list from settings.json. Run once at server start, like the tool
 * timeouts. The default isn't written to the file: it would stay there when a
 * later version changes it.
 */
export function loadBlockedPluginParams(): void {
  const value = readBlockedPluginParamsSetting();

  if (value === undefined || isNameList(value)) {
    current = value ?? DEFAULT_BLOCKED;

    return;
  }

  nodeWarn(
    `Ignored blockedPluginParams in settings.json: ${JSON.stringify(value)} ` +
      `isn't a list of names. Using ${JSON.stringify(DEFAULT_BLOCKED)}.`,
  );
  current = DEFAULT_BLOCKED;
}

/**
 * @param value - The setting as written in the file
 * @returns Whether it is a list of text, none of it blank: a blank entry would
 *   match every param
 */
function isNameList(value: unknown): value is string[] {
  return (
    Array.isArray(value) &&
    value.every((item) => typeof item === "string" && item.trim() !== "")
  );
}
