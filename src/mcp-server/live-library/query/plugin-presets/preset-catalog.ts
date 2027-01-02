// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { lstat } from "node:fs/promises";
import { createHash } from "node:crypto";
import {
  type CatalogPlugin,
  type PresetEntry,
} from "#src/shared/max/contracts/plugin-presets.ts";
import { korgPresets } from "./korg/korg-presets.ts";
import { dunePresets } from "./dune/dune-presets.ts";
import { auPresets } from "./au/au-presets.ts";
import { serumPresets } from "./serum/serum-presets.ts";
import { type PluginPreset } from "./types.ts";

interface Catalog {
  entries: PresetEntry[];
  resolve: (preset: string) => Promise<PluginPreset>;
}

const catalogs = new Map<
  CatalogPlugin,
  { expires: number; pending: Promise<Catalog> }
>();

/**
 * Reuse the index across pages and auditions, reading patch data only on load.
 * @param plugin - Instrument family and supported format
 * @returns Labels for search and a private lookup by opaque id
 */
export async function presetCatalog(plugin: CatalogPlugin): Promise<Catalog> {
  const cached = catalogs.get(plugin);

  if (cached != null && cached.expires > Date.now()) {
    return await cached.pending;
  }

  const pending = buildCatalog(plugin);

  catalogs.set(plugin, { expires: Date.now() + 300_000, pending });

  try {
    return await pending;
  } catch (error) {
    if (catalogs.get(plugin)?.pending === pending) {
      catalogs.delete(plugin);
    }

    throw error;
  }
}

async function buildCatalog(plugin: CatalogPlugin): Promise<Catalog> {
  const patches = await scan(plugin);
  const byId = new Map<string, PluginPreset>();
  const paths = [...new Set(patches.map(sourcePath))];
  const versions = new Map<string, string | undefined>();

  for (let i = 0; i < paths.length; i += 16) {
    await Promise.all(
      paths.slice(i, i + 16).map(async (path) => {
        versions.set(path, await fileVersion(path));
      }),
    );
  }

  const entries: PresetEntry[] = [];

  for (const patch of patches) {
    const { name, bank, category, tags, searchTerms, key } = patch;
    const version = versions.get(sourcePath(patch));

    if (version == null) {
      continue;
    }

    const hash = createHash("sha256")
      .update(JSON.stringify([plugin, key, version, bank, name]))
      .digest("hex");
    const preset = "ppal:" + hash.slice(0, 20);

    if (byId.has(preset)) {
      continue;
    }

    byId.set(preset, patch);
    entries.push({ preset, name, bank, category, tags, searchTerms });
  }

  if (entries.length === 0) {
    throw new Error("No installed presets found for this plug-in");
  }

  entries.sort(
    (a, b) =>
      a.name.localeCompare(b.name) ||
      (a.bank ?? "").localeCompare(b.bank ?? "") ||
      a.preset.localeCompare(b.preset),
  );

  async function resolve(preset: string): Promise<PluginPreset> {
    const patch = byId.get(preset);

    if (patch == null) {
      throw new Error("Unknown preset for this plug-in. Repeat presetSearch.");
    }

    const path = sourcePath(patch);

    if ((await fileVersion(path)) !== versions.get(path)) {
      catalogs.delete(plugin);
      throw new Error(
        "Preset file changed or disappeared. Repeat presetSearch.",
      );
    }

    return patch;
  }

  return { entries, resolve };
}

function sourcePath(patch: PluginPreset): string {
  return patch.key.split("\0", 1)[0] ?? "";
}

async function fileVersion(path: string): Promise<string | undefined> {
  const stat = await lstat(path, { bigint: true }).catch(() => null);

  return stat?.isFile()
    ? [stat.dev, stat.ino, stat.size, stat.ctimeNs].join(":")
    : undefined;
}

function scan(plugin: CatalogPlugin): Promise<PluginPreset[]> {
  if (plugin === "serum") {
    return serumPresets();
  }

  if (plugin === "korg") {
    return korgPresets();
  }

  if (plugin === "dune") {
    return dunePresets();
  }

  return auPresets(plugin);
}
