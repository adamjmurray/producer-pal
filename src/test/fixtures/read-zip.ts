// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic), Codex (OpenAI)
// SPDX-License-Identifier: MIT

import { inflateRawSync } from "node:zlib";

/**
 * Read a zip back through its central directory, the way unzip tools do.
 *
 * @param zip - Archive bytes
 * @returns Each entry's name and contents, in zip order
 */
export function readZip(zip: Buffer): Map<string, Buffer> {
  const end = zip.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  const entries = new Map<string, Buffer>();
  let pos = zip.readUInt32LE(end + 16);

  for (let i = 0; i < zip.readUInt16LE(end + 10); i++) {
    const size = zip.readUInt32LE(pos + 20);
    const nameLength = zip.readUInt16LE(pos + 28);
    const local = zip.readUInt32LE(pos + 42);
    const start =
      local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
    const raw = zip.subarray(start, start + size);

    entries.set(
      zip.toString("utf8", pos + 46, pos + 46 + nameLength),
      zip.readUInt16LE(pos + 10) === 8 ? inflateRawSync(raw) : raw,
    );
    pos += 46 + nameLength + zip.readUInt16LE(pos + 30);
  }

  return entries;
}
