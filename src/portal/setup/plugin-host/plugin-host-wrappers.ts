// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { join } from "node:path";

/**
 * The companion devices every install copies into the User Library: the plug-in
 * host wrappers, the MPE adapter and the listener. `name` is what Live's browser calls each
 * one (`WRAPPER_NAMES` in the tools for the wrappers), `folder` is where Live
 * files it, and `repoDir` is its folder under `max-for-live-device/`.
 */
export const PLUGIN_HOST_WRAPPERS = [
  {
    name: "PPal Plug-in Effect",
    fileName: "PPal Plug-in Effect.amxd",
    folder: ["Presets", "Audio Effects", "Max Audio Effect"],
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
    name: "PPal Listener",
    fileName: "PPal Listener.amxd",
    folder: ["Presets", "Audio Effects", "Max Audio Effect"],
    repoDir: "listener",
  },
] as const;

/** The companion device files' bytes, base64, keyed by file name. */
export type PluginHostSource = Record<string, string>;

/**
 * @param userLibrary - Absolute path to the User Library
 * @param wrapper - One of {@link PLUGIN_HOST_WRAPPERS}
 * @returns Where that device is, or would be
 */
export function pluginHostPath(
  userLibrary: string,
  wrapper: (typeof PLUGIN_HOST_WRAPPERS)[number],
): string {
  return join(userLibrary, ...wrapper.folder, wrapper.fileName);
}
