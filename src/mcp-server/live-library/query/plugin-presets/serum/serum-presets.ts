// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { type FileHandle } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, isAbsolute, join, relative, sep } from "node:path";
import { openLiveDb } from "../../../live-db.ts";
import {
  presetFiles,
  readBytes,
  readPresetFile,
  scanPresetHeaders,
} from "../preset-files.ts";
import { type PluginPreset } from "../types.ts";
import { headerSize, presetHeader, serumState } from "./helpers/serum-state.ts";

const maxFile = 16 * 1024 * 1024;

interface BrowserLabels {
  category?: string;
  tags: string[];
}

/**
 * Scan only the headers in Serum's selected library. A previous installation
 * may have left a duplicate factory bank in a default folder.
 * @returns Serum 2 instrument presets
 */
export async function serumPresets(): Promise<PluginPreset[]> {
  const { preferences, defaults } = libraryPaths();
  const configured = await presetPath(preferences);

  for (const folder of new Set([configured, ...defaults])) {
    if (folder == null) {
      continue;
    }

    const root = join(folder, "Presets");
    const files = await presetFiles(root, ".SerumPreset");

    if (files.length === 0) {
      continue;
    }

    // The browser database may not exist yet or may use a different schema.
    const labels = await browserLabels(folder).catch(() => null);

    return await scanPresetHeaders(files, maxFile, (path, file, size) =>
      catalogEntry(root, path, file, size, labels),
    );
  }

  return [];
}

function libraryPaths() {
  const home = homedir();

  if (process.platform === "win32") {
    const appData = process.env.APPDATA ?? join(home, "AppData", "Roaming");

    return {
      preferences: join(appData, "Xfer", "Serum 2", "Serum2Prefs.json"),
      defaults: [join(home, "Documents", "Xfer", "Serum 2 Presets")],
    };
  }

  const path = "Library/Audio/Presets/Xfer Records/Serum 2 Presets";

  return {
    preferences: join(home, "Library", "Preferences", "Serum2Prefs.json"),
    defaults: [join("/", path), join(home, path)],
  };
}

async function presetPath(preferences: string): Promise<string | null> {
  try {
    const data = await readPresetFile(preferences, 1024 * 1024);
    const folder: unknown = JSON.parse(data.toString())["Serum Presets Path"];

    if (typeof folder === "string" && isAbsolute(folder)) {
      return folder;
    }
  } catch {
    // Serum creates this file on first use.
  }

  return null;
}

async function browserLabels(folder: string) {
  const db = await openLiveDb(join(folder, "System", "presets.db"));
  const labels = new Map<string, BrowserLabels>();

  try {
    const rows = db.prepare(`
      SELECT p.hash, p.category, t.name AS tag
      FROM Presets p
      LEFT JOIN Presets_Tags pt USING (preset_id)
      LEFT JOIN Tags t USING (tag_id)
      WHERE p.file_ext = 'SerumPreset'
    `);

    for (const { hash, category, tag } of rows.iterate()) {
      if (typeof hash !== "string") {
        continue;
      }

      const entry: BrowserLabels = labels.get(hash) ?? { tags: [] };

      if (typeof category === "string" && category) {
        entry.category = category;
      }

      if (typeof tag === "string" && tag) {
        entry.tags.push(tag);
      }

      labels.set(hash, entry);
    }

    return labels;
  } finally {
    db.close();
  }
}

async function catalogEntry(
  root: string,
  path: string,
  file: FileHandle,
  size: number,
  labels: Map<string, BrowserLabels> | null,
): Promise<PluginPreset> {
  const length = headerSize(await readBytes(file, 0, 17));

  if (size <= length + 25) {
    throw new Error("Truncated Serum preset");
  }

  const { hash, presetName, presetAuthor, presetDescription, tags } =
    presetHeader(await readBytes(file, 17, length + 8));

  const browser = labels?.get(hash);

  return {
    key: path,
    bank: relative(root, dirname(path)).split(sep).join("/") || "Presets",
    name: presetName,
    ...(browser?.category && { category: browser.category }),
    tags: [...new Set([...tags, ...(browser?.tags ?? [])].filter(Boolean))],
    searchTerms: [presetAuthor, presetDescription].filter(Boolean),
    load: async (state) => {
      const data = await readPresetFile(path, maxFile).catch(() => {
        throw new Error("Cannot read the selected Serum 2 preset");
      });

      return serumState(state, data);
    },
  };
}
