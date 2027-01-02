// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { homedir } from "node:os";
import { basename, dirname, extname, join, relative } from "node:path";
import { inflateSync } from "node:zlib";
import {
  fxpChunk,
  presetFiles,
  readBytes,
  readPresetFile,
  scanPresetHeaders,
} from "../preset-files.ts";
import { type PluginPreset } from "../types.ts";

const maxFile = 8 * 1024 * 1024;
const banks = "Synapse Audio/DUNE 3/Soundbanks";

/**
 * DUNE stores native and legacy banks together. Only DNE3 programs match
 * the DUNE 3 AU state format.
 * @param roots - Candidate soundbank paths, in priority order
 * @returns Native DUNE 3 presets
 */
export async function dunePresets(
  roots = [
    join(homedir(), "Music", banks),
    join("/Library/Application Support", banks),
  ],
): Promise<PluginPreset[]> {
  for (const root of roots) {
    const files = await presetFiles(root, ".fxp");

    if (files.length > 0) {
      return await scanPresetHeaders(
        files,
        maxFile,
        async (path, file, size) => {
          checkHeader(await readBytes(file, 0, 92), size);

          return {
            key: path,
            name: basename(path, extname(path)),
            bank: relative(root, dirname(path)) || "Soundbanks",
            load: (state) => duneState(path, state),
          };
        },
      );
    }
  }

  return [];
}

function checkHeader(bytes: Buffer, size: number): void {
  if (
    !fxpChunk(bytes, size, ["DNE3"]) ||
    !validChunk(bytes.subarray(60), size - 60)
  ) {
    throw new Error("Invalid DUNE 3 preset");
  }
}

function validChunk(bytes: Buffer, size: number): boolean {
  return (
    size > 32 &&
    bytes.toString("latin1", 0, 4) === "ngis" &&
    bytes.readUInt32LE(12) === size - 32 &&
    Math.trunc(bytes.readUInt32LE(20) / 1000) === 3
  );
}

async function duneState(path: string, state: Buffer): Promise<Buffer> {
  if (!validChunk(state, state.length)) {
    throw new Error("Expected DUNE 3 AU state");
  }

  const data = await readPresetFile(path, maxFile);

  checkHeader(data, data.length);
  // Verify the compressed stream before passing the original chunk to DUNE.
  inflateSync(data.subarray(92), { maxOutputLength: 16 * 1024 * 1024 });

  return data.subarray(60);
}
