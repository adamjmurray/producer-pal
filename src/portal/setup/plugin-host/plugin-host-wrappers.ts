// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { join } from "node:path";

const MAX_AUDIO_EFFECTS = ["Presets", "Audio Effects", "Max Audio Effect"];

/**
 * The companion devices every install copies into the User Library: the plug-in
 * host wrappers, the MPE adapter and the analyzer. `name` is what Live's browser
 * calls each one (`WRAPPER_NAMES` in the tools for the wrappers), `folder` is
 * where Live files it, and `repoDir` is its folder under `max-for-live-device/`.
 */
export const PLUGIN_HOST_WRAPPERS = [
  {
    name: "PPal Plug-in Effect",
    fileName: "PPal Plug-in Effect.amxd",
    folder: MAX_AUDIO_EFFECTS,
    repoDir: "plugin-host",
  },
  {
    name: "PPal Plug-in Instrument",
    fileName: "PPal Plug-in Instrument.amxd",
    folder: ["Presets", "Instruments", "Max Instrument"],
    repoDir: "plugin-host",
  },
  {
    name: "PPal MPE Adapter",
    fileName: "PPal MPE Adapter.amxd",
    folder: ["Presets", "MIDI Effects", "Max MIDI Effect"],
    repoDir: "mpe-adapter",
  },
  {
    name: "PPal Analyzer",
    fileName: "PPal Analyzer.amxd",
    folder: MAX_AUDIO_EFFECTS,
    repoDir: "listener",
  },
] as const;

/**
 * Companion device files an older release installed under another name. An
 * install leaves them, since a Live Set can still point at one; status reports
 * them and uninstall removes them.
 */
export const OLD_DEVICE_FILES = [
  {
    fileName: "PPal Listener.amxd",
    folder: MAX_AUDIO_EFFECTS,
    replacedBy: "PPal Analyzer",
  },
] as const;

/** The companion device files' bytes, base64, keyed by file name. */
export type PluginHostSource = Record<string, string>;

/**
 * @param userLibrary - Absolute path to the User Library
 * @param wrapper - One of {@link PLUGIN_HOST_WRAPPERS} or {@link OLD_DEVICE_FILES}
 * @returns Where that device is, or would be
 */
export function pluginHostPath(
  userLibrary: string,
  wrapper: { folder: readonly string[]; fileName: string },
): string {
  return join(userLibrary, ...wrapper.folder, wrapper.fileName);
}
