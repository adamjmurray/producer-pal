// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import {
  mkdirSync,
  mkdtempSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { open } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { presetFiles, readBytes, readPresetFile } from "../preset-files.ts";

let root: string;
let path: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "ppal-preset-files-"));
  path = join(root, "test.FXP");
  writeFileSync(path, "abcdef");
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

describe("preset files", () => {
  it("skips hidden files, unrelated suffixes and folders beyond the depth limit", async () => {
    const folder = join(root, "Subfolder");
    const nested = join(folder, "nested.fxp");

    mkdirSync(folder);
    writeFileSync(nested, "nested");
    writeFileSync(join(root, "._test.fxp"), "hidden");
    writeFileSync(join(root, "test.fxp.bak"), "backup");

    await expect(presetFiles(root, ".fxp", 0)).resolves.toStrictEqual([path]);
    await expect(presetFiles(root, ".fxp")).resolves.toStrictEqual([
      path,
      nested,
    ]);
    await expect(
      presetFiles(join(root, "missing"), ".fxp"),
    ).resolves.toStrictEqual([]);
  });

  it.runIf(process.platform !== "win32")(
    "skips links and rejects a substituted file",
    async () => {
      const link = join(root, "linked.fxp");

      symlinkSync(path, link);
      symlinkSync(root, join(root, "loop"));
      await expect(presetFiles(root, ".fxp")).resolves.toStrictEqual([path]);
      await expect(readPresetFile(link, 10)).rejects.toThrow(/ELOOP|EMLINK/);
    },
  );

  it("reads only regular files within the size limit", async () => {
    await expect(readPresetFile(path, 6)).resolves.toStrictEqual(
      Buffer.from("abcdef"),
    );
    await expect(readPresetFile(path, 5)).rejects.toThrow("oversized");
    await expect(readPresetFile(root, 1024)).rejects.toThrow(
      /oversized|EISDIR|EPERM/,
    );
  });

  it("rejects truncation, negative offsets and oversized allocations", async () => {
    const file = await open(path, "r");

    try {
      await expect(readBytes(file, 1, 3)).resolves.toStrictEqual(
        Buffer.from("bcd"),
      );
      await expect(readBytes(file, 5, 2)).rejects.toThrow("Truncated");
      await expect(readBytes(file, -1, 1)).rejects.toThrow("range");
      await expect(readBytes(file, 0, 128 * 1024 * 1024)).rejects.toThrow(
        "range",
      );
      await expect(readBytes(file, 0, 1.5)).rejects.toThrow("range");
    } finally {
      await file.close();
    }
  });
});
