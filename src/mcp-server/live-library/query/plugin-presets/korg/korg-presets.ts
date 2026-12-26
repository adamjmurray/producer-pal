// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { basename } from "node:path";
import { decodeJuce, encodeJuce } from "../juce.ts";
import {
  presetFiles,
  readBytes,
  readPresetFile,
  scanPresetHeaders,
} from "../preset-files.ts";
import { type PluginPreset } from "../types.ts";

const directory =
  "/Users/Shared/KORG/multipoly native/System/Internal/Database/Data";
const maxSize = 1024 * 1024;
// Korg's typed container declares a Performance v2 followed by ObjectInfo.
const header = Buffer.from(
  "4b6f726725000000080112110a0b506572666f726d616e636510021801120e0a0a4f626a656374496e666f1801",
  "hex",
);
const start = header.length + 4;
const model = Buffer.from([0xca, 1, 3, 77, 112, 120]); // ObjectInfo field 25: Mpx

/**
 * Index multi/poly native performances, skipping programs and other objects.
 * @param root - Internal database's Data folder
 * @returns One loadable AU preset per performance UUID
 */
export async function korgPresets(root = directory): Promise<PluginPreset[]> {
  const files = await presetFiles(root, "", 1);

  return await scanPresetHeaders(files, maxSize, async (path, file, size) => {
    const prefix = await readBytes(file, 0, start + 128);
    const offset = infoOffset(prefix, size);
    const tail = await readBytes(file, offset, size - offset);
    const { name, tags } = metadata(prefix, tail, path);

    return {
      key: path,
      name,
      bank: "multi/poly",
      tags,
      load: async (state) => {
        const data = await readPresetFile(path, maxSize).catch(() => {
          throw new Error("Cannot read the selected multi/poly performance");
        });
        const end = infoOffset(data, data.length);

        if (
          !data.subarray(end).equals(tail) ||
          !data.subarray(0, prefix.length).equals(prefix)
        ) {
          throw new Error("The selected multi/poly performance changed");
        }

        return replacePerformance(
          state,
          tail.subarray(4),
          data.subarray(start, end),
        );
      },
    };
  });
}

function infoOffset(data: Buffer, size: number): number {
  const offset =
    data.length < start ? 0 : start + data.readUInt32LE(header.length);

  if (
    !data.subarray(0, header.length).equals(header) ||
    offset < start + 128 ||
    size - offset < 25 ||
    size - offset > 4096
  ) {
    throw new Error("Invalid multi/poly performance");
  }

  return offset;
}

// ObjectInfo starts with a UUID, label, optional source and category labels.
// Only these short length-delimited protobuf fields have single-byte sizes.
function metadata(prefix: Buffer, tail: Buffer, path: string) {
  const info = tail.subarray(4);
  const key = info.subarray(2, 18).toString("hex");

  if (
    tail.readUInt32LE() !== info.length ||
    info.readUInt16BE() !== 0x0a10 ||
    key !== basename(path).replaceAll("-", "") ||
    !info.includes(model)
  ) {
    throw new Error("Invalid multi/poly metadata");
  }

  const size = info.readUInt8(19);
  const label = info.subarray(20, 20 + size);
  const name = label.toString();

  if (
    info[18] !== 0x12 ||
    size > 126 ||
    !name.trim() ||
    prefix[start] !== 10 ||
    prefix[start + 1] !== size ||
    !prefix.subarray(start + 2, start + 2 + size).equals(label)
  ) {
    throw new Error("Invalid multi/poly performance name");
  }

  const tags: string[] = [];
  let pos = 20 + size;

  while (info[pos] === 0x1a || info[pos] === 0x2a) {
    const length = info.readUInt8(pos + 1);
    const end = pos + 2 + length;

    if (length >= 128 || end > info.length) {
      throw new Error("Invalid multi/poly category");
    }

    const tag = info.toString("utf8", pos + 2, end);

    if (info[pos] === 0x2a && tag !== "None") {
      tags.push(tag);
    }

    pos = end;
  }

  return { name, tags };
}

function replacePerformance(
  state: Buffer,
  info: Buffer,
  object: Buffer,
): Buffer {
  if (
    state.length < 9 ||
    state.toString("ascii", 0, 4) !== "VC2!" ||
    state.readUInt32LE(4) !== state.length - 9 ||
    state.at(-1) !== 0
  ) {
    throw new Error("Invalid multi/poly AU state");
  }

  const xml = state.toString("utf8", 8, state.length - 1);
  const pattern =
    /<Performance performanceObjectInfo="([^"]+)" performanceObject="[^"]+"\/>/;
  const match = pattern.exec(xml);

  if (
    match == null ||
    !decodeJuce(match[1] as string).includes(model) ||
    xml.indexOf("<Performance ") !== xml.lastIndexOf("<Performance ")
  ) {
    throw new Error("Missing multi/poly AU performance");
  }

  const replacement = `<Performance performanceObjectInfo="${encodeJuce(info)}" performanceObject="${encodeJuce(object)}"/>`;
  const output = Buffer.from(xml.replace(pattern, replacement));
  const result = Buffer.concat([state.subarray(0, 8), output, Buffer.alloc(1)]);

  result.writeUInt32LE(output.length, 4);

  return result;
}
