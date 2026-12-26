// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { basename, dirname, isAbsolute, join } from "node:path";
import { presetFiles, readPresetFile } from "../../preset-files.ts";
import { type PluginPreset } from "../../types.ts";
import { decodeXml } from "./decode-xml.ts";

const samplerStart = "SAMPLER {";
const maxSize = 16 * 1024 * 1024;
const grand = "EZK2-SessionGrand";
const grandName = "EZkeys 2 Session Grand";

/**
 * Read full sampler presets, excluding legacy EZkeys and kit-only presets.
 * @param plugin - Toontrack instrument
 * @param shared - Shared macOS folder
 * @returns Full presets with library and mixer settings
 */
export async function toontrackPresets(
  plugin: "ezdrummer" | "ezkeys",
  shared: string,
): Promise<PluginPreset[]> {
  const keys = plugin === "ezkeys";
  const fileName = keys ? "Configs" : "ezd3presetconf";
  const root = await libraryFolder(shared, keys);
  const presets: PluginPreset[] = [];

  if (root == null) {
    return [];
  }

  for (const file of await presetFiles(root, fileName, 1)) {
    const room = basename(dirname(file));
    const supported = keys ? room === grand : /^EZX3_[\w -]+$/.test(room);

    if (!supported || basename(file) !== fileName) {
      continue;
    }

    const rows = await readRows(file, keys).catch(() => null);

    if (rows == null) {
      continue;
    }

    for (const name of fullPresets(rows, room).keys()) {
      presets.push({
        key: file + "\0" + name,
        name,
        bank: keys
          ? grandName
          : room.slice(5).replaceAll(/([a-z])([A-Z])/g, "$1 $2"),
        load: async (state) => {
          const current = await readRows(file, keys);
          const start = fullPresets(current, room).get(name);

          if (start == null) {
            throw new Error("Toontrack preset changed");
          }

          const sample = keys
            ? keysSampler(current, start)
            : drumSampler(current, start, room);

          return replaceSampler(state, sample);
        },
      });
    }
  }

  return presets;
}

async function libraryFolder(shared: string, keys: boolean) {
  const file = keys
    ? "com.toontrack.ezkeys.plist"
    : "com.toontrack.superior.auezdrummer.plist";
  const config = await readPresetFile(
    join(shared, "Toontrack/Preferences", file),
    1024 * 1024,
  ).catch(() => null);
  const pattern = keys
    ? /<key>SoundPath<\/key>\s*<string>([^<]+)<\/string>/
    : /<key>SourcePath<\/key>\s*<string>([^<]+)<\/string>/;
  const path = pattern.exec(config?.toString() ?? "")?.[1];

  return path != null && isAbsolute(path) ? decodeXml(path) : null;
}

async function readRows(file: string, keys: boolean): Promise<string[]> {
  const data = await readPresetFile(file, maxSize);
  const text = keys ? samplerConfig(data) : data;

  return new TextDecoder("utf8", { fatal: true }).decode(text).split(/\r?\n/);
}

// The TTFS directory stores an offset, byte count and NUL-terminated name.
function samplerConfig(data: Buffer): Buffer {
  if (data.length < 20 || data.toString("latin1", 0, 4) !== "ttfs") {
    throw new Error("Invalid EZkeys library");
  }

  const count = data.readUInt32LE(16);
  let cursor = 20;

  for (let index = 0; index < count && cursor + 8 < data.length; index++) {
    const start = data.readUInt32LE(cursor);
    const length = data.readUInt32LE(cursor + 4);
    const end = data.indexOf(0, cursor + 8);

    if (end < 0 || start <= end || start + length > data.length) {
      break;
    }

    if (data.toString("utf8", cursor + 8, end) === "samplerpresetconf") {
      return data.subarray(start, start + length);
    }

    cursor = end + 1;
  }

  throw new Error("Missing EZkeys sampler presets");
}

function fullPresets(rows: string[], room: string): Map<string, number> {
  const result = new Map<string, number>();

  for (const [index, row] of rows.entries()) {
    const previous = rows[index - 1] ?? "";

    if (room === grand && row === `soundlib "${grand}"`) {
      const name = /^"([^"]+)"(?: DEFAULT)? \{$/.exec(previous)?.[1];

      if (name != null) {
        result.set(name, index - 1);
      }
    } else if (
      row === "EZD3fp" &&
      rows[index + 1] === "version 5" &&
      rows[index + 2] === `EZX "${room}"`
    ) {
      const header = /^"([^"]+)"(?: "([^"]+)")? \{$/.exec(previous);
      const name = header?.[2] ?? header?.[1];

      if (name != null) {
        result.set(name, index - 1);
      }
    }
  }

  return result;
}

function blockEnd(rows: string[], start: number): number {
  let depth = 0;

  for (let index = start; index < rows.length; index++) {
    const row = rows[index]?.trim();

    if (row?.endsWith("{")) {
      depth++;
    }

    if (row === "}" && --depth === 0) {
      return index;
    }
  }

  throw new Error("Incomplete Toontrack block");
}

function keysSampler(rows: string[], start: number): string[] {
  const stop = blockEnd(rows, start);
  const body = rows.slice(start + 2, stop);

  // Early Session Grand patches label the instrument setup as a drum kit.
  if (
    body[0] === "drums {" &&
    body[1] === 'sticks  "Drumsticks"' &&
    body[2] === 'kicktool "Felt"' &&
    body[3] === "crmat 1"
  ) {
    body.splice(0, 4, "instrumentsetup {");
  }

  if (body[0] !== "instrumentsetup {" || !body.includes("macros {")) {
    throw new Error("Invalid EZkeys full preset");
  }

  return [samplerStart, `soundlib "${grand}" "${grandName}"`, ...body, "}"];
}

function drumSampler(rows: string[], start: number, room: string): string[] {
  const stop = blockEnd(rows, start);
  const sample = [
    samplerStart,
    "HQ {",
    `soundlib "${room}"`,
    "mastervol 1",
    "mastervol2 1",
    "}",
  ];

  for (let index = start + 4; index < stop; index++) {
    const line = rows[index] ?? "";

    if (line.trim() === "kit {") {
      index = blockEnd(rows, index);
    } else {
      sample.push(line.replace(/^(instbox \d+) "[^"]*" \{$/, "$1 {"));
    }
  }

  sample.push("}");

  if (!sample.some((line) => /^instbox \d+ \{$/.test(line))) {
    throw new Error("Invalid EZdrummer full preset");
  }

  return sample;
}

function replaceSampler(state: Buffer, sample: string[]): Buffer {
  const current = new TextDecoder("utf8", { fatal: true })
    .decode(state)
    .split("\n");
  const base = current.indexOf(samplerStart);

  if (base < 0 || current.lastIndexOf(samplerStart) !== base) {
    throw new Error("Invalid Toontrack state");
  }

  if (
    !sample.includes("mixer {") ||
    blockEnd(sample, 0) !== sample.length - 1
  ) {
    throw new Error("Invalid Toontrack mixer");
  }

  return Buffer.from(
    [
      ...current.slice(0, base),
      ...sample,
      ...current.slice(blockEnd(current, base) + 1),
    ].join("\n"),
  );
}
