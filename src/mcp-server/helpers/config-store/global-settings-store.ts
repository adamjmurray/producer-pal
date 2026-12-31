// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

// The machine-global settings file, ~/.producer-pal/settings.json. Small
// non-content preferences shared by the device and every client — as opposed to
// the markdown slots beside it (context.md, system-prompt.md), which hold user
// content and get their own byte-faithful store. Filesystem access is Node-side
// only, so the chat UI round-trips through /settings.
//
// Unknown keys are preserved across writes so an older build can't silently drop
// a setting a newer one added.

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { errorMessage } from "#src/shared/error-message.ts";
import { nodeWarn } from "../../node-for-max-logger.ts";
import {
  homeConfigDir,
  isHomeConfigDirInert,
  stripBom,
  writeConfigFileAtomic,
} from "./config-markdown-store.ts";

const FILENAME = "settings.json";

// Machine settings (network access, dismissed notices), not content a model
// sees, so they stay in the real folder while an eval uses a scratch one.
function settingsPath(): string {
  return join(homeConfigDir(), FILENAME);
}

export interface GlobalSettings {
  /**
   * Whether Producer Pal may check GitHub for a newer release. Opt-OUT: the
   * default is true, so behavior is unchanged for anyone who never touches it.
   */
  autoUpdateCheck: boolean;
  /**
   * The version whose update notification the user dismissed, or null. Keyed by
   * version rather than a build identity because every build of a cycle now
   * carries a distinct `-rcN` version (see version-check.ts) — so a dismissal
   * suppresses exactly that release and lifts on the next one.
   */
  dismissedUpdateVersion: string | null;
  /**
   * Whether the device may show its "Finish installation" notice while the
   * device copy or the remote script in the User Library is missing or behind.
   * Opt-OUT, like the update check: the default is true.
   */
  warnIfInstallIncomplete: boolean;
}

export const DEFAULT_GLOBAL_SETTINGS: GlobalSettings = {
  autoUpdateCheck: true,
  dismissedUpdateVersion: null,
  warnIfInstallIncomplete: true,
};

/**
 * Read the machine-global settings, falling back to defaults for anything
 * missing, mistyped, or unreadable. Never throws: these are preferences, and a
 * corrupt file must not wedge the features that read them.
 *
 * @returns The current settings, with defaults filled in
 */
export function readGlobalSettings(): GlobalSettings {
  const raw = readRaw();

  return {
    autoUpdateCheck:
      typeof raw.autoUpdateCheck === "boolean"
        ? raw.autoUpdateCheck
        : DEFAULT_GLOBAL_SETTINGS.autoUpdateCheck,
    dismissedUpdateVersion:
      typeof raw.dismissedUpdateVersion === "string"
        ? raw.dismissedUpdateVersion
        : DEFAULT_GLOBAL_SETTINGS.dismissedUpdateVersion,
    warnIfInstallIncomplete:
      typeof raw.warnIfInstallIncomplete === "boolean"
        ? raw.warnIfInstallIncomplete
        : DEFAULT_GLOBAL_SETTINGS.warnIfInstallIncomplete,
  };
}

/**
 * Merge a partial update into the settings file and return the result. Writes
 * to a temp file and renames it into place so a crash mid-write can't leave a
 * half-written file.
 *
 * @param patch - Fields to change; omitted fields keep their stored value
 * @returns The settings after the merge
 * @throws When the file exists but can't be read or parsed, so a save never
 *   replaces a file it couldn't read
 */
export function updateGlobalSettings(
  patch: Partial<GlobalSettings>,
): GlobalSettings {
  if (isHomeConfigDirInert()) {
    return readGlobalSettings();
  }

  writeRaw({ ...readRawForWrite(), ...patch });

  return readGlobalSettings();
}

/**
 * Whether other computers on the network may connect. Kept out of GlobalSettings
 * so /settings can neither show nor change it: only the device does. Anything
 * but exactly `true` reads as off.
 *
 * @returns True when the server should listen on all interfaces
 */
export function readAllowNetwork(): boolean {
  return readRaw().allowNetwork === true;
}

/**
 * Save the network access setting, keeping every other key.
 *
 * @param allowNetwork - Whether other computers may connect
 * @throws When the file exists but can't be read or parsed
 */
export function writeAllowNetwork(allowNetwork: boolean): void {
  writeSetting({ allowNetwork });
}

/**
 * Whether ppal-read-clip may attach a clip's audio file. Kept out of
 * GlobalSettings because /config owns it, beside the Direct Live API setting.
 *
 * @returns True when it was turned on
 */
export function readSampleAudioEnabled(): boolean {
  return readRaw().sampleAudioEnabled === true;
}

/**
 * Save the sample audio setting, keeping every other key.
 *
 * @param sampleAudioEnabled - Whether ppal-read-clip may attach audio files
 * @throws When the file exists but can't be read or parsed
 */
export function writeSampleAudioEnabled(sampleAudioEnabled: boolean): void {
  writeSetting({ sampleAudioEnabled });
}

/**
 * The tool timeouts as written in the file, unchecked (tool-timeouts.ts checks
 * them). Kept out of GlobalSettings so /settings can neither show nor change
 * them: they are edited by hand.
 *
 * @returns Each value, or undefined when absent
 */
export function readTimeoutSettings(): {
  mcpTimeoutSeconds: unknown;
  builtInTimeoutSeconds: unknown;
} {
  const { mcpTimeoutSeconds, builtInTimeoutSeconds } = readRaw();

  return { mcpTimeoutSeconds, builtInTimeoutSeconds };
}

/**
 * The blocked plug-in params as written in the file, unchecked
 * (blocked-plugin-params.ts checks them). Edited by hand, like the timeouts.
 *
 * @returns The value, or undefined when absent
 */
export function readBlockedPluginParamsSetting(): unknown {
  return readRaw().blockedPluginParams;
}

/**
 * Save one setting that isn't in GlobalSettings, keeping every other key.
 *
 * @param setting - The key and its new value
 * @throws When the file exists but can't be read or parsed
 */
function writeSetting(setting: Record<string, unknown>): void {
  if (isHomeConfigDirInert()) {
    return;
  }

  writeRaw({ ...readRawForWrite(), ...setting });
}

function writeRaw(settings: Record<string, unknown>): void {
  writeConfigFileAtomic(
    settingsPath(),
    `${JSON.stringify(settings, null, 2)}\n`,
  );
}

/**
 * Read the settings file for display: a missing, unreadable or malformed file
 * warns (except when missing) and yields {} so callers use defaults.
 *
 * @returns The parsed file contents, or {} when absent or unusable
 */
function readRaw(): Record<string, unknown> {
  try {
    return readRawStrict();
  } catch (error) {
    nodeWarn(errorMessage(error));

    return {};
  }
}

/**
 * Read the settings file before overwriting it. Unlike readRaw, a file that
 * exists but can't be read or parsed is an error: writing {...{}, patch} would
 * erase everything else in it.
 *
 * @returns The parsed file contents, or {} when the file is absent
 * @throws When the file exists but can't be read or parsed into an object
 */
function readRawForWrite(): Record<string, unknown> {
  try {
    return readRawStrict();
  } catch (error) {
    throw new Error(
      `${errorMessage(error)}. Nothing was saved: fix or delete ${settingsPath()} and try again.`,
      { cause: error },
    );
  }
}

// A missing file is the normal empty-by-default case ({}); anything else
// throws.
function readRawStrict(): Record<string, unknown> {
  if (isHomeConfigDirInert()) {
    return {};
  }

  const target = settingsPath();
  let text: string;

  try {
    text = stripBom(readFileSync(target, "utf8"));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return {};
    }

    throw new Error(`Failed to read ${target}: ${errorMessage(error)}`, {
      cause: error,
    });
  }

  // An empty file holds no settings, like a missing one.
  if (text.trim() === "") {
    return {};
  }

  let parsed: unknown;

  try {
    parsed = JSON.parse(text);
  } catch (error) {
    throw new Error(`Malformed ${target}: ${errorMessage(error)}`, {
      cause: error,
    });
  }

  if (parsed == null || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error(`Malformed ${target}: not a JSON object`);
  }

  return parsed as Record<string, unknown>;
}
