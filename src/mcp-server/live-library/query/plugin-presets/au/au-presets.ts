// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { homedir } from "node:os";
import {
  basename,
  dirname,
  extname,
  isAbsolute,
  join,
  relative,
  sep,
} from "node:path";
import {
  fxpChunk,
  presetFiles,
  readPresetFile,
  readBytes,
  scanPresetHeaders,
} from "../preset-files.ts";
import { type PluginPreset } from "../types.ts";
import { toontrackPresets } from "./helpers/toontrack-presets.ts";
import { omnispherePresets } from "./helpers/omnisphere-presets.ts";

const megabyte = 1024 * 1024;
const categories = new Map([
  ["AR", "Arpeggio"],
  ["BA", "Bass"],
  ["BR", "Brass"],
  ["DR", "Drums"],
  ["GT", "Guitar"],
  ["LD", "Lead"],
  ["PD", "Pad"],
  ["PL", "Pluck"],
  ["PN", "Piano"],
  ["ST", "Strings"],
]);

/**
 * Discover AU presets on macOS. Read the selected payload only on recall.
 * @param plugin - Supported instrument
 * @param paths - macOS user and shared folders
 * @returns Library entries with private loaders
 */
export async function auPresets(
  plugin: "nexus" | "vital" | "ezdrummer" | "ezkeys" | "omnisphere",
  paths?: { home: string; shared: string },
): Promise<PluginPreset[]> {
  const home = paths?.home ?? homedir();
  const shared = paths?.shared ?? "/Users/Shared";
  const support = join(home, "Library/Application Support");

  switch (plugin) {
    case "nexus":
      return await nexusPresets(join(shared, "reFX/nexus/settings.json"));
    case "vital":
      return await vitalPresets(home, join(support, "vital"));
    case "ezdrummer":
    case "ezkeys":
      return await toontrackPresets(plugin, shared);
    case "omnisphere":
      return await omnispherePresets(
        join(
          support,
          "Spectrasonics/STEAM/Omnisphere/Settings Library/Patches",
        ),
      );
    default:
      throw new Error("Unknown AU preset library");
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value != null && typeof value === "object" && !Array.isArray(value);
}

async function settings(file: string): Promise<Record<string, unknown>> {
  try {
    const data = await readPresetFile(file, 8 * megabyte);
    const value: unknown = JSON.parse(data.toString());

    if (isRecord(value)) {
      return value;
    }
  } catch {
    // An optional preferences file may not exist yet.
  }

  return {};
}

async function nexusPresets(preferences: string): Promise<PluginPreset[]> {
  const config = await settings(preferences);
  const presets: PluginPreset[] = [];

  for (const [location, folder] of [
    [config.library_folder, "Presets"],
    [config.user_folder, "User presets"],
  ] as const) {
    if (typeof location !== "string" || !isAbsolute(location)) {
      continue;
    }

    const root = join(location, folder);
    const files = await presetFiles(root, ".fxp");
    const patches = await scanPresetHeaders(
      files,
      16 * megabyte,
      async (path, file, size) => {
        validateNexus(await readBytes(file, 0, 76), size);
        const name = basename(path, extname(path));
        const category = categories.get(name.slice(0, 2));

        return {
          key: path,
          name,
          bank: relative(root, dirname(path)) || folder,
          tags: category == null ? [] : [category],
          load: async () => {
            const data = await readPresetFile(path, 16 * megabyte);

            validateNexus(data, data.length);

            return data.subarray(60);
          },
        };
      },
    );

    for (const patch of patches) {
      presets.push(patch);
    }
  }

  return presets;
}

function validateNexus(data: Buffer, size: number): void {
  if (
    size < 76 ||
    !fxpChunk(data, size, ["NEXU"]) ||
    data.toString("latin1", 60, 65) !== "NEXUS"
  ) {
    throw new Error("Invalid Nexus FXP preset");
  }
}

async function vitalPresets(
  home: string,
  support: string,
): Promise<PluginPreset[]> {
  const { data_directory: directory } = await settings(
    join(support, "Vital.config"),
  );
  const root =
    typeof directory === "string" && isAbsolute(directory)
      ? directory
      : join(home, "Music/Vital");
  const cache = await settings(join(support, "Vital.library"));
  const files = await presetFiles(root, ".vital");

  return files.map((path) => {
    const tags = [cache.style_cache, cache.author_cache]
      .map((values) => (isRecord(values) ? values[path] : null))
      .filter(
        (value): value is string => typeof value === "string" && value !== "",
      );

    return {
      key: path,
      name: basename(path, extname(path)),
      bank:
        relative(root, path)
          .split(sep)
          .slice(0, -1)
          .filter((part) => part !== "Presets")
          .join("/") || "Vital",
      tags,
      load: () => vitalPayload(path),
    };
  });
}

async function vitalPayload(path: string): Promise<Buffer> {
  const data = await readPresetFile(path, 16 * megabyte);
  const text = new TextDecoder("utf8", { fatal: true }).decode(data);
  const end = text.indexOf("\0");
  const source = (end < 0 ? text : text.slice(0, end)).trimEnd();

  if (!text.slice(source.length).replaceAll("\0", "").trim()) {
    const preset: unknown = JSON.parse(source);

    if (isRecord(preset) && isRecord(preset.settings)) {
      return Buffer.from(source + "\0");
    }
  }

  throw new Error("Invalid Vital preset");
}
