// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic), Codex (OpenAI)
// SPDX-License-Identifier: MIT

import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { platformSupport } from "#src/test/fixtures/platform-support.ts";
import { readZip } from "#src/test/fixtures/read-zip.ts";
import { zipFiles, zipFolders } from "./zip-archive.ts";

let scratch: string;

beforeEach(() => {
  scratch = mkdtempSync(join(tmpdir(), "ppal-zip-"));
});

afterEach(() => {
  rmSync(scratch, { recursive: true, force: true });
});

/**
 * @param file - File to write, relative to the scratch src folder
 * @param content - What to write
 */
function write(file: string, content: string | Buffer): void {
  const full = join(scratch, "src", file);

  mkdirSync(join(full, ".."), { recursive: true });
  writeFileSync(full, content);
}

describe("zipFolders", () => {
  it("zips nested folders at the zip root, skipping named files", () => {
    const binary = Buffer.from([0, 1, 2, 255, 254]);

    write("alpha/SKILL.md", "# Alpha\n".repeat(200));
    write("alpha/scripts/run.mjs", "console.log('ünïcode');\n");
    write("alpha/.DS_Store", "junk");
    write("beta/data.bin", binary);
    write("gamma/left-out.md", "not zipped");

    const zip = join(scratch, "out.zip");

    zipFolders(zip, join(scratch, "src"), ["alpha", "beta"], [".DS_Store"]);

    const entries = readZip(readFileSync(zip));

    expect([...entries.keys()]).toStrictEqual([
      "alpha/",
      "alpha/scripts/",
      "alpha/scripts/run.mjs",
      "alpha/SKILL.md",
      "beta/",
      "beta/data.bin",
    ]);
    expect(entries.get("alpha/SKILL.md")?.toString()).toBe(
      "# Alpha\n".repeat(200),
    );
    expect(entries.get("alpha/scripts/run.mjs")?.toString()).toBe(
      "console.log('ünïcode');\n",
    );
    expect(entries.get("beta/data.bin")).toStrictEqual(binary);
  });

  it.skipIf(!platformSupport.symlinks)(
    "zips the contents of a symlinked folder",
    () => {
      write("shared/notes.md", "shared");
      write("alpha/SKILL.md", "# Alpha");
      symlinkSync(join(scratch, "src/shared"), join(scratch, "src/alpha/link"));

      const zip = join(scratch, "out.zip");

      zipFolders(zip, join(scratch, "src"), ["alpha"]);

      expect(
        readZip(readFileSync(zip)).get("alpha/link/notes.md")?.toString(),
      ).toBe("shared");
    },
  );
});

it("preserves root and nested paths for files supplied in memory", () => {
  const zip = join(scratch, "plugin.zip");
  const files = {
    ".codex-plugin/plugin.json": Buffer.from('{"name":"test"}'),
    ".mcp.json": Buffer.from('{"mcpServers":{}}'),
  };

  zipFiles(zip, files);

  expect(Object.fromEntries(readZip(readFileSync(zip)))).toStrictEqual(files);
});
