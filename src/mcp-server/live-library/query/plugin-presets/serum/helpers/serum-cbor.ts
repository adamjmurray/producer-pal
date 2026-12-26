// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

// Keep each value's original CBOR bytes. Decoding and re-encoding numbers
// would lose the distinction between floats and integers in synth parameters.

/**
 * Split a Serum map into named values, checking every nested item's bounds.
 * @param data - Decompressed preset
 * @returns Top-level keys and their encoded values
 */
export function serumCbor(data: Buffer): Map<string, Buffer> {
  let offset = 0;

  function header() {
    const byte = data.readUInt8(offset++);
    const type = byte >> 5;
    const size = byte & 31;

    if (size < 24) {
      return { type, value: size };
    }

    if (size > 27) {
      throw new Error("Unsupported Serum CBOR item");
    }

    const width = 1 << (size - 24);
    const value =
      width === 8
        ? Number(data.readBigUInt64BE(offset))
        : data.readUIntBE(offset, width);

    offset += width;

    return { type, value };
  }

  function skip(depth: number): void {
    if (depth > 64) {
      throw new Error("Serum preset is nested too deeply");
    }

    const { type, value } = header();

    if (type === 2 || type === 3) {
      offset += value;

      if (offset > data.length) {
        throw new Error("Truncated Serum preset");
      }
    } else if (type === 4 || type === 5 || type === 6) {
      const count = type === 6 ? 1 : value * (type === 5 ? 2 : 1);

      for (let i = 0; i < count; i++) {
        skip(depth + 1);
      }
    }
  }

  const map = header();

  if (map.type !== 5 || map.value > 4096) {
    throw new Error("Invalid Serum preset map");
  }

  const parts = new Map<string, Buffer>();

  for (let i = 0; i < map.value; i++) {
    const key = header();

    if (key.type !== 3 || key.value > 256) {
      throw new Error("Invalid Serum preset key");
    }

    const name = data.toString("utf8", offset, offset + key.value);

    offset += key.value;

    if (parts.has(name)) {
      throw new Error("Duplicate Serum preset key");
    }

    const start = offset;

    skip(0);
    parts.set(name, data.subarray(start, offset));
  }

  if (offset !== data.length) {
    throw new Error("Unexpected data after Serum preset");
  }

  return parts;
}

/**
 * @param parts - Named CBOR values for one component
 * @returns The component's CBOR map
 */
export function packCbor(parts: Map<string, Buffer>): Buffer {
  const blocks = [head(5, parts.size)];

  for (const [key, value] of parts) {
    blocks.push(cborValue(key), value);
  }

  return Buffer.concat(blocks);
}

/**
 * @param value - Metadata string or version number
 * @returns CBOR value
 */
export function cborValue(value: string | number): Buffer {
  if (typeof value === "number") {
    return head(0, value);
  }

  const text = Buffer.from(value);

  return Buffer.concat([head(3, text.length), text]);
}

/**
 * @param type - CBOR major type
 * @param value - Length or unsigned integer
 * @returns Header for a definite-length item
 */
function head(type: number, value: number): Buffer {
  const prefix = type << 5;

  if (value < 24) {
    return Buffer.from([prefix + value]);
  }

  if (value < 256) {
    return Buffer.from([prefix + 24, value]);
  }

  if (value < 65536) {
    return Buffer.from([prefix + 25, value >> 8, value & 255]);
  }

  throw new Error("Serum metadata is too large");
}
