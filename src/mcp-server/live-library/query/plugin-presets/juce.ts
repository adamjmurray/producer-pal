// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

// JUCE packs six bits at a time, least significant first.
const alphabet =
  ".ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+";
const maxBytes = 32 * 1024 * 1024;

/**
 * Read a size-prefixed JUCE memory block.
 * @param text - Encoded snapshot field
 * @returns Its original bytes
 */
export function decodeJuce(text: string): Buffer {
  const header = /^(\d{1,8})\./.exec(text);
  const size = Number(header?.[1]);

  if (
    header == null ||
    size > maxBytes ||
    text.length - header[0].length !== Math.ceil((size * 8) / 6)
  ) {
    throw new Error("Invalid plug-in state size");
  }

  const data = Buffer.alloc(size);
  let bits = 0,
    remaining = 0,
    written = 0;

  for (let i = header[0].length; i < text.length; i++) {
    const value = alphabet.indexOf(text.charAt(i));

    if (value < 0) {
      throw new Error("Invalid plug-in state encoding");
    }

    bits |= value << remaining;
    remaining += 6;

    if (remaining >= 8) {
      data[written++] = bits & 255;
      bits >>>= 8;
      remaining -= 8;
    }
  }

  return data;
}

/**
 * Encode a JUCE memory block for vst~.
 * @param data - Raw state bytes
 * @returns Size-prefixed snapshot field
 */
export function encodeJuce(data: Buffer): string {
  if (data.length > maxBytes) {
    throw new Error("Plug-in state too large");
  }

  const output = Buffer.alloc(Math.ceil((data.length * 8) / 6));
  let bits = 0,
    remaining = 0,
    written = 0;

  for (const byte of data) {
    bits |= byte << remaining;
    remaining += 8;

    while (remaining >= 6) {
      output[written++] = alphabet.charCodeAt(bits & 63);
      bits >>>= 6;
      remaining -= 6;
    }
  }

  if (remaining > 0) {
    output[written] = alphabet.charCodeAt(bits);
  }

  return data.length + "." + output.toString("ascii");
}
