// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { createHash } from "node:crypto";
import zlib from "node:zlib";
import { z } from "zod";
import { decodeJuce, encodeJuce } from "../../juce.ts";
import { cborValue, packCbor, serumCbor } from "./serum-cbor.ts";

const magic = "XferJson\0";
const maxBody = 16 * 1024 * 1024;
const metadata = z.object({
  fileType: z.literal("SerumPreset"),
  hash: z.string().regex(/^[a-f0-9]{32}$/),
  product: z.literal("Serum2"),
  productVersion: z.string(),
  url: z.string(),
  vendor: z.literal("Xfer Records"),
  version: z.number().int().min(0).max(65535),
  presetName: z.string().min(1),
  presetAuthor: z.string().default(""),
  presetDescription: z.string().default(""),
  tags: z.array(z.string()).default([]),
});

// Serum saves these settings in the editor and the rest in the processor.
const controls = new Set([
  "ClipPlayer",
  "Filter",
  "GranularOsc",
  "MultiSampleOsc",
  "Osc",
  "SerumGUI",
  "SpectralOsc",
  "WTOsc",
  "arpBankDisplayName",
  "clipBankDisplayName",
  "presetAuthor",
  "presetDescription",
  "presetName",
]);

/**
 * @param state - Current VST3 state, including its VC2! envelope
 * @param preset - Complete .SerumPreset file
 * @returns State with both Serum components replaced
 */
export function serumState(state: Buffer, preset: Buffer): Buffer {
  if (typeof zlib.zstdDecompressSync !== "function") {
    throw new Error(
      "Serum 2 presets require a version of Max with Zstandard support",
    );
  }

  const size = state.length - 9;

  if (
    state.toString("utf8", 0, 4) !== "VC2!" ||
    size < 0 ||
    state.readUInt32LE(4) !== size ||
    state.at(-1) !== 0
  ) {
    throw new Error("Invalid Serum 2 VST3 state");
  }

  const end = 17 + headerSize(preset);
  const {
    hash,
    fileType,
    tags: _tags,
    presetName,
    presetAuthor,
    presetDescription,
    ...common
  } = presetHeader(preset.subarray(17, end + 8));
  const frame = preset.subarray(end + 8);

  if (checksum(frame) !== hash) {
    throw new Error("Damaged Serum preset");
  }

  const expected = preset.readUInt32LE(end);
  const body = zlib.zstdDecompressSync(frame, {
    maxOutputLength: expected,
    params: { [zlib.constants.ZSTD_d_windowLogMax]: 24 },
  });

  if (body.length !== expected) {
    throw new Error("Wrong Serum preset size");
  }

  const parts = serumCbor(body);

  if (
    !parts.get("fileType")?.equals(cborValue(fileType)) ||
    !parts.get("product")?.equals(cborValue(common.product)) ||
    !parts.has("Osc")
  ) {
    throw new Error("Invalid Serum 2 instrument preset");
  }

  const processor = new Map<string, Buffer>();
  const controller = new Map<string, Buffer>();

  for (const [key, value] of parts) {
    if (key !== "fileType") {
      (controls.has(key) ? controller : processor).set(key, value);
    }
  }

  const editor = {
    ...common,
    presetName,
    presetAuthor,
    presetDescription,
    component: "controller",
  };

  processor.set("component", cborValue("processor"));

  for (const [key, value] of Object.entries(editor)) {
    controller.set(key, cborValue(value));
  }

  controller.set("presetHasBeenEdited", Buffer.from([0xf4]));

  const xml = state.toString("utf8", 8, state.length - 1);
  const updated = replaceComponent(
    xml,
    "IComponent",
    { ...common, component: "processor" },
    processor,
  );
  const output = replaceComponent(
    updated,
    "IEditController",
    editor,
    controller,
  );
  const start = Buffer.from(state.subarray(0, 8));

  start.writeUInt32LE(Buffer.byteLength(output), 4);

  return Buffer.concat([start, Buffer.from(output), Buffer.from([0])]);
}

/**
 * @param bytes - XferJson prefix
 * @returns Length of the following JSON
 */
export function headerSize(bytes: Buffer): number {
  if (bytes.toString("utf8", 0, 9) !== magic) {
    throw new Error("Invalid Serum header");
  }

  const size = Number(bytes.readBigUInt64LE(9));

  if (size > 64 * 1024) {
    throw new Error("Oversized Serum header");
  }

  return size;
}

/**
 * @param bytes - JSON followed by the size and format words
 * @returns Instrument preset metadata
 */
export function presetHeader(bytes: Buffer): z.infer<typeof metadata> {
  const end = bytes.length - 8;
  const size = bytes.readUInt32LE(end);

  if (!size || size > maxBody || bytes.readUInt32LE(end + 4) !== 2) {
    throw new Error("Unsupported Serum preset format");
  }

  return metadata.parse(JSON.parse(bytes.toString("utf8", 0, end)));
}

function replaceComponent(
  xml: string,
  tag: string,
  header: Record<string, string | number>,
  parts: Map<string, Buffer>,
): string {
  const startTag = "<" + tag + ">";
  const start = xml.indexOf(startTag) + startTag.length;
  const end = xml.indexOf("</" + tag + ">", start);

  if (start < startTag.length || end < 0 || xml.includes(startTag, start)) {
    throw new Error("Missing or duplicate Serum state component");
  }

  const current = decodeJuce(xml.slice(start, end));
  const info = JSON.parse(
    current.toString("utf8", 17, 17 + headerSize(current)),
  );

  if (info.product !== header.product || info.component !== header.component) {
    throw new Error("Expected a Serum 2 VST3 instrument");
  }

  const body = packCbor(parts);
  const frame = zlib.zstdCompressSync(body);
  const fields = { ...header, hash: checksum(frame) };
  const json = Buffer.from(
    JSON.stringify(fields, Object.keys(fields).toSorted()),
  );
  const prefix = Buffer.alloc(17);
  const format = Buffer.alloc(8);

  prefix.write(magic);
  prefix.writeBigUInt64LE(BigInt(json.length), 9);
  format.writeUInt32LE(body.length);
  format.writeUInt32LE(2, 4);

  const encoded = encodeJuce(Buffer.concat([prefix, json, format, frame]));

  return xml.slice(0, start) + encoded + xml.slice(end);
}

function checksum(frame: Buffer): string {
  return createHash("md5").update(frame).digest("hex");
}
