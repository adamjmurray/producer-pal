// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { readZip } from "#src/test/fixtures/read-zip.ts";
import { writeCodexPluginZip } from "./codex-plugin-zip.ts";

let scratch: string;

beforeEach(() => {
  scratch = mkdtempSync(join(tmpdir(), "ppal-codex-plugin-"));
});

afterEach(() => {
  rmSync(scratch, { recursive: true, force: true });
});

describe("writeCodexPluginZip", () => {
  it.each([
    ["producer-pal@latest", ["-y", "producer-pal@latest"]],
    [
      "https://example.com/producer-pal-1.0.0.tgz",
      [
        "-y",
        "--allow-remote=all",
        "https://example.com/producer-pal-1.0.0.tgz",
      ],
    ],
  ])("runs %s with npx", (spec, args) => {
    const zip = join(scratch, "plugin.zip");

    writeCodexPluginZip(zip, spec);

    const entries = readZip(readFileSync(zip));

    expect([...entries.keys()]).toStrictEqual([
      ".codex-plugin/plugin.json",
      ".mcp.json",
      "assets/producer-pal-logo.png",
    ]);
    expect(
      JSON.parse(entries.get(".mcp.json")?.toString() ?? ""),
    ).toStrictEqual({
      mcpServers: { "producer-pal": { command: "npx", args } },
    });
  });
});
