// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { join } from "node:path";

const audioEffectFolder = [
  "Presets",
  "Audio Effects",
  "Max Audio Effect",
] as const;

/**
 * Companion devices installed into the User Library. `name` matches Live's
 * browser, `folder` is in the library and `repoDir` is in max-for-live-device/.
 */
export const PLUGIN_HOST_WRAPPERS = [
  {
    name: "PPal Plug-in Effect",
    fileName: "PPal Plug-in Effect.amxd",
    folder: audioEffectFolder,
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
    folder: audioEffectFolder,
    repoDir: "listener",
  },
  {
    name: "PPal Capture",
    fileName: "PPal Capture.amxd",
    folder: audioEffectFolder,
    repoDir: "capture",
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
