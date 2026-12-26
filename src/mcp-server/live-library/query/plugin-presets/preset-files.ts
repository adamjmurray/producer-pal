// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { constants } from "node:fs";
import { type FileHandle, open, opendir } from "node:fs/promises";
import { join } from "node:path";
import { type PluginPreset } from "./types.ts";

const maxEntries = 100_000;
const maxRead = 64 * 1024 * 1024;

/**
 * Walk a preset library, skipping hidden entries and links inside the root.
 * @param root - Vendor library path
 * @param extension - Case-insensitive file suffix
 * @param depth - How many levels below the root to visit
 * @returns Absolute paths, empty for missing libraries
 */
export async function presetFiles(
  root: string,
  extension: string,
  depth = 12,
): Promise<string[]> {
  const files: string[] = [];
  const suffix = extension.toLowerCase();
  const folders = [{ path: root, depth }];
  let remaining = maxEntries;

  for (const folder of folders) {
    const dir = await opendir(folder.path).catch(() => null);

    if (dir == null) {
      continue;
    }

    for await (const entry of dir) {
      if (--remaining < 0) {
        throw new Error("Preset library too large");
      }

      if (entry.name.startsWith(".")) {
        continue;
      }

      const path = join(folder.path, entry.name);

      if (entry.isDirectory() && folder.depth > 0) {
        folders.push({ path, depth: folder.depth - 1 });
      } else if (entry.isFile() && entry.name.toLowerCase().endsWith(suffix)) {
        files.push(path);
      }
    }
  }

  return files;
}

/**
 * Read a whole preset or settings file without trusting its declared size.
 * @param path - Discovered file path
 * @param limit - Largest accepted file in bytes
 * @returns File bytes
 */
export async function readPresetFile(
  path: string,
  limit: number,
): Promise<Buffer> {
  return await withPresetFile(path, limit, (file, size) =>
    readBytes(file, 0, size),
  );
}

/**
 * Limit open handles while scanning a bank. An unreadable patch shouldn't
 * hide the rest of the bank.
 * @param files - Files found under a preset library
 * @param limit - Largest accepted file in bytes
 * @param entry - Read one preset's metadata
 * @returns Recognized presets in discovery order
 */
export async function scanPresetHeaders(
  files: string[],
  limit: number,
  entry: (
    path: string,
    file: FileHandle,
    size: number,
  ) => Promise<PluginPreset>,
): Promise<PluginPreset[]> {
  const presets: PluginPreset[] = [];

  for (let i = 0; i < files.length; i += 16) {
    const batch = await Promise.all(
      files
        .slice(i, i + 16)
        .map((path) =>
          withPresetFile(path, limit, (file, size) =>
            entry(path, file, size),
          ).catch(() => null),
        ),
    );

    for (const preset of batch) {
      if (preset != null) {
        presets.push(preset);
      }
    }
  }

  return presets;
}

async function withPresetFile<T>(
  path: string,
  limit: number,
  read: (file: FileHandle, size: number) => Promise<T>,
): Promise<T> {
  const file = await open(
    path,
    constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK,
  );

  try {
    const stats = await file.stat();

    if (!stats.isFile() || stats.size > limit) {
      throw new Error("Invalid or oversized preset file");
    }

    return await read(file, stats.size);
  } finally {
    await file.close();
  }
}

/**
 * Read exactly one bounded region of a library.
 * @param file - Open file
 * @param offset - First byte
 * @param length - Requested bytes
 * @returns Bytes at the given offset
 */
export async function readBytes(
  file: FileHandle,
  offset: number,
  length: number,
): Promise<Buffer> {
  if (
    !Number.isSafeInteger(offset) ||
    offset < 0 ||
    !Number.isSafeInteger(length) ||
    length < 0 ||
    length > maxRead ||
    !Number.isSafeInteger(offset + length)
  ) {
    throw new Error("Invalid preset file range");
  }

  const data = Buffer.alloc(length);
  let done = 0;

  while (done < length) {
    const { bytesRead } = await file.read(
      data,
      done,
      length - done,
      offset + done,
    );

    if (bytesRead === 0) {
      throw new Error("Truncated preset file");
    }

    done += bytesRead;
  }

  return data;
}

/**
 * Validate an FXP program header before reading or applying its chunk.
 * @param header - First 60 or more bytes of the FXP file
 * @param size - Total file size in bytes
 * @param ids - Accepted four-character plug-in IDs
 * @returns Whether the FPCh and file lengths agree
 */
export function fxpChunk(header: Buffer, size: number, ids: string[]): boolean {
  const id = header.toString("latin1", 16, 20);

  return (
    header.length >= 60 &&
    size > 60 &&
    header.toString("latin1", 0, 4) === "CcnK" &&
    header.toString("latin1", 8, 12) === "FPCh" &&
    ids.includes(id) &&
    (header.readUInt32BE(4) === size - 8 ||
      (id === "NEXU" && header.readUInt32BE(4) === 0)) &&
    header.readUInt32BE(56) === size - 60
  );
}
