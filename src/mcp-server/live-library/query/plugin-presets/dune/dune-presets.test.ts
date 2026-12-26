// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { deflateSync } from "node:zlib";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { dunePresets } from "./dune-presets.ts";

function program(id = "DNE3", version = 3003) {
  const compressed = deflateSync(Buffer.from("Test program"));
  const bytes = Buffer.alloc(92 + compressed.length);

  bytes.write("CcnK");
  bytes.writeUInt32BE(bytes.length - 8, 4);
  bytes.write("FPCh", 8);
  bytes.write(id, 16);
  bytes.writeUInt32BE(bytes.length - 60, 56);
  bytes.write("ngis", 60);
  bytes.writeUInt32LE(compressed.length, 72);
  bytes.writeUInt32LE(version, 80);
  compressed.copy(bytes, 92);

  return bytes;
}

describe("DUNE 3 soundbanks", () => {
  let root: string;
  let file: string;

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), "dune-presets-"));
    file = join(root, "User", "Pluck.FXP");
    mkdirSync(join(root, "User"));
  });

  afterEach(() => {
    rmSync(root, { recursive: true, force: true });
  });

  it("indexes only native DUNE 3 files in the first available bank", async () => {
    const patch = program("DNE3", 3001);

    writeFileSync(file, patch);
    writeFileSync(join(root, "Dune 2.fxp"), program("DUE2", 2210));
    writeFileSync(join(root, "Old.fxp"), program("DNE3", 2210));
    writeFileSync(join(root, "Broken.fxp"), patch.subarray(0, 91));

    const presets = await dunePresets([join(root, "Missing"), root, root]);

    expect(presets).toStrictEqual([
      { key: file, name: "Pluck", bank: "User", load: expect.any(Function) },
    ]);
    expect(await presets[0]!.load(program().subarray(60))).toStrictEqual(
      patch.subarray(60),
    );
  });

  it("rejects incompatible AU state and corrupt or changed files", async () => {
    const patch = program();
    const state = patch.subarray(60);

    writeFileSync(file, patch);
    const [preset] = await dunePresets([root]);

    await expect(preset!.load(Buffer.alloc(0))).rejects.toThrow("DUNE 3 AU");
    writeFileSync(file, program("DUE2", 2210));
    await expect(preset!.load(state)).rejects.toThrow("Invalid DUNE 3");
    const damaged = Buffer.from(patch);

    damaged.writeUInt32LE(0, 92);
    writeFileSync(file, damaged);
    await expect(preset!.load(state)).rejects.toThrow(
      /header|data|compression/i,
    );
  });

  it("uses a label for top-level entries and handles missing libraries", async () => {
    expect(await dunePresets([root])).toStrictEqual([]);
    writeFileSync(join(root, "Sound.fxp"), program());
    const list = await dunePresets([root]);

    expect(list[0]?.bank).toBe("Soundbanks");
  });
});
