// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { encodeJuce } from "../juce.ts";
import { korgPresets } from "./korg-presets.ts";

let root: string;
let path: string;
const id = "11223344-5566-7788-9900-112233445566";
const label = Buffer.from("Pad");
const object = Buffer.concat([Buffer.from([10, 3]), label, Buffer.alloc(128)]);
const info = Buffer.concat([
  Buffer.from([10, 16]),
  Buffer.from(id.replaceAll("-", ""), "hex"),
  Buffer.from([18, 3]),
  label,
  Buffer.from("\x1a\x04file\x2a\x04Lead\x2a\x04None"),
  Buffer.from([0xca, 1, 3]),
  Buffer.from("Mpx"),
]);

function sized(data: Buffer) {
  const len = Buffer.alloc(4);

  len.writeUInt32LE(data.length);

  return Buffer.concat([len, data]);
}

function file(metadata = info) {
  const header = Buffer.from(
    "\x08\x01\x12\x11\x0a\x0bPerformance\x10\x02\x18\x01\x12\x0e\x0a\x0aObjectInfo\x18\x01",
  );

  return Buffer.concat([
    Buffer.from("Korg"),
    sized(header),
    sized(object),
    sized(metadata),
  ]);
}

function state(data: Buffer, meta = info) {
  const xml = Buffer.from(
    `<PluginState><Performance performanceObjectInfo="${encodeJuce(meta)}" performanceObject="${encodeJuce(data)}"/><Settings label="ērģeles"/></PluginState>`,
  );

  return Buffer.concat([Buffer.from("VC2!"), sized(xml), Buffer.alloc(1)]);
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "ppal-korg-"));
  path = join(root, id);
  writeFileSync(path, file());
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

describe("KORG multi/poly native", () => {
  it("indexes only matching UUIDs, replacing both fields and preserving AU settings", async () => {
    writeFileSync(join(root, "bad"), file());
    const presets = await korgPresets(root);

    expect(presets).toHaveLength(1);
    expect(presets[0]).toStrictEqual({
      key: path,
      name: "Pad",
      tags: ["Lead"],
      bank: "multi/poly",
      load: expect.any(Function),
    });
    const before = state(Buffer.from("old"), info.subarray(-6));

    expect(await presets[0]?.load(before)).toStrictEqual(state(object));
  });

  it("ignores truncated files, other object types and inconsistent labels", async () => {
    for (const offset of [0, 45, 51, 186, 205, 206, 210]) {
      const bytes = file();

      bytes[offset] = 255;
      writeFileSync(path, bytes);
      await expect(korgPresets(root)).resolves.toStrictEqual([]);
    }
  });

  it("rejects another model or a malformed AU envelope", async () => {
    const [preset] = await korgPresets(root);

    await expect(preset?.load(state(object, label))).rejects.toThrow(
      "Missing multi/poly",
    );
    await expect(preset?.load(Buffer.alloc(0))).rejects.toThrow(
      "Invalid multi/poly",
    );
  });

  it("refuses a changed or missing preset", async () => {
    const [preset] = await korgPresets(root);
    const bytes = file();

    bytes[60] = 42;
    writeFileSync(path, bytes);
    await expect(preset?.load(state(object))).rejects.toThrow("changed");
    rmSync(path);
    await expect(preset?.load(state(object))).rejects.toThrow("Cannot read");
  });
});
