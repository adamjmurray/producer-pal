// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { constants } from "node:fs";
import { open } from "node:fs/promises";
import { basename, extname, relative, sep } from "node:path";
import { presetFiles, readBytes, readPresetFile } from "../../preset-files.ts";
import { type PluginPreset } from "../../types.ts";
import { decodeXml } from "./decode-xml.ts";

const patchSuffix = ".prt_omn";
const indexEnd = "</FileSystem>\n";
const maxPatch = 4 * 1024 * 1024;
const maxIndex = 1024 * 1024;
const openFlags =
  constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK;

/**
 * Catalog STEAM database indexes and loose patches.
 * @param root - Omnisphere Patches folder
 * @returns Part-one patches, without reading whole sound banks
 */
export async function omnispherePresets(root: string): Promise<PluginPreset[]> {
  const presets: PluginPreset[] = [];

  for (const path of await presetFiles(root, "")) {
    const suffix = extname(path);

    if (suffix === ".db") {
      const entries = await databasePresets(path).catch(() => []);

      for (const entry of entries) {
        presets.push(entry);
      }
    } else if (suffix === patchSuffix) {
      const [bank, ...tags] = relative(root, path).split(sep).slice(0, -1);

      presets.push({
        key: path,
        name: basename(path, patchSuffix),
        bank: bank ?? "User",
        tags,
        load: async (state) =>
          replacePart(state, await readPresetFile(path, maxPatch)),
      });
    }
  }

  return presets;
}

async function databasePresets(path: string): Promise<PluginPreset[]> {
  const file = await open(path, openFlags);

  try {
    const stats = await file.stat();

    if (!stats.isFile()) {
      return [];
    }

    const bytes = await readBytes(file, 0, Math.min(maxIndex, stats.size));
    const end = bytes.indexOf(indexEnd);

    if (end < 0 || bytes.toString("latin1", 0, 13) !== "<FileSystem>\n") {
      return [];
    }

    const index = new TextDecoder("utf8", { fatal: true }).decode(
      bytes.subarray(0, end),
    );
    const base = end + indexEnd.length;

    return parseIndex(index, path, base, stats.size, stats.mtimeMs);
  } finally {
    await file.close();
  }
}

function parseIndex(
  index: string,
  path: string,
  base: number,
  length: number,
  modified: number,
): PluginPreset[] {
  const presets: PluginPreset[] = [];
  const folders: string[] = [];
  const bank = basename(path, ".db");

  for (const row of index.split("\n")) {
    const directory = /^<DIR name="([^"]+)">$/.exec(row)?.[1];

    if (directory != null) {
      if (folders.length >= 16 || directory.length > 255) {
        return [];
      }

      folders.push(decodeXml(directory));
      continue;
    }

    if (row === "</DIR>") {
      if (folders.pop() == null) {
        return [];
      }

      continue;
    }

    const entry =
      /^<FILE name="([^"]+)\.prt_omn" offset="(\d+)" size="(\d+)"\/>$/.exec(
        row,
      );

    if (entry?.[1] == null) {
      continue;
    }

    const offset = base + Number(entry[2]);
    const size = Number(entry[3]);

    if (
      !Number.isSafeInteger(offset) ||
      size <= 0 ||
      size > maxPatch ||
      offset + size > length
    ) {
      continue;
    }

    const name = decodeXml(entry[1]);

    presets.push({
      key: [path, ...folders, name].join("\0"),
      bank,
      tags: [...folders],
      name,
      load: async (state) => {
        const file = await open(path, openFlags);

        try {
          const stats = await file.stat();

          if (
            !stats.isFile() ||
            stats.size !== length ||
            stats.mtimeMs !== modified
          ) {
            throw new Error("Omnisphere library changed");
          }

          return replacePart(state, await readBytes(file, offset, size));
        } finally {
          await file.close();
        }
      },
    });
  }

  return folders.length === 0 ? presets : [];
}

function engine(data: Buffer): [number, number] {
  const start = data.indexOf("<SynthEngine");
  const end = data.indexOf("</SynthEngine>", start);
  const nested = data.indexOf("<SynthEngine", start + 1);

  if (
    start < 0 ||
    end < 0 ||
    (nested >= 0 && nested < end) ||
    !/^<SynthEngine ?>/.test(data.toString("latin1", start, start + 15))
  ) {
    throw new Error("Invalid Omnisphere patch");
  }

  return [start, end + "</SynthEngine>".length];
}

function replacePart(state: Buffer, patch: Buffer): Buffer {
  const [start, end] = engine(state);
  const [from, to] = engine(patch);
  const part = state.indexOf("<SynthSubEngine>");

  if (
    part < 0 ||
    start !== part + "<SynthSubEngine>".length ||
    state.indexOf("</SynthSubEngine>", start) < end ||
    !/^<AmberPart ?>\n?$/.test(patch.toString("latin1", 0, from)) ||
    !patch.includes("</AmberPart>", to)
  ) {
    throw new Error("Invalid Omnisphere part");
  }

  return Buffer.concat([
    state.subarray(0, start),
    patch.subarray(from, to),
    state.subarray(end),
  ]);
}
