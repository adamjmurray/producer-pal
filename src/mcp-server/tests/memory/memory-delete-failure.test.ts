// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// A file that can't be deleted (locked, read-only) must make forget and rename
// fail, not report success while the old file is still on disk.

import { existsSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import {
  forgetMemory,
  listMemoryEntries,
  rememberMemory,
  renameMemory,
} from "#src/mcp-server/helpers/memory/memory-store.ts";
import { registerMemoryCollectionRoutes } from "#src/mcp-server/routes/memory-collection-route.ts";
import {
  type MarkdownRouteServer,
  errorOf,
  failDeleteAt,
  putJson,
  startMarkdownRouteServer,
  useTempConfigDir,
} from "../config-dir-test-helpers.ts";

vi.mock(import("#src/mcp-server/node-for-max-logger.ts"), () => ({
  nodeLog: vi.fn(),
  nodeInfo: vi.fn(),
  nodeWarn: vi.fn(),
  nodeError: vi.fn(),
}));

vi.mock(import("node:fs"), async (importOriginal) => {
  const { withFsFaults } = await import("../config-dir-test-helpers.ts");

  return withFsFaults(await importOriginal());
});

const getDir = useTempConfigDir();

/**
 * Absolute path to a file in the temp memory dir.
 * @param file - Basename under memory/
 * @returns Absolute file path
 */
function memoryPath(file: string): string {
  return join(getDir(), "memory", file);
}

/**
 * The index file's text.
 * @returns Contents of MEMORY.md
 */
function readIndex(): string {
  return readFileSync(memoryPath("MEMORY.md"), "utf8");
}

describe("forgetMemory when the file can't be deleted", () => {
  it("throws, keeps the entry, and leaves the index matching the folder", () => {
    rememberMemory({ name: "locked", description: "d", body: "b" });
    rememberMemory({ name: "other", description: "d", body: "b" });
    failDeleteAt(memoryPath("locked.md"));

    expect(() => forgetMemory("locked")).toThrow(
      /Couldn't delete memory "locked"/,
    );
    expect(existsSync(memoryPath("locked.md"))).toBe(true);
    expect(listMemoryEntries().map((e) => e.name)).toContain("locked");
    expect(readIndex()).toContain("locked");
  });
});

describe("forgetMemory when only the index can't be deleted", () => {
  it("still reports the forgotten entry as gone", () => {
    rememberMemory({ name: "last", description: "d", body: "b" });
    failDeleteAt(memoryPath("MEMORY.md"));

    expect(forgetMemory("last")).toBe(true);
    expect(existsSync(memoryPath("last.md"))).toBe(false);
  });
});

describe("renameMemory when the old file can't be deleted", () => {
  it("keeps the both-exist error when the index can't be rebuilt either", () => {
    rememberMemory({ name: "old-name", description: "d", body: "b" });
    rmSync(memoryPath("MEMORY.md"));
    mkdirSync(memoryPath("MEMORY.md"));
    failDeleteAt(memoryPath("old-name.md"));

    expect(() =>
      renameMemory("old-name", {
        name: "new-name",
        description: "d",
        body: "b",
      }),
    ).toThrow(/both exist now/);
  });

  it("says both files exist now and indexes both", () => {
    rememberMemory({ name: "old-name", description: "d", body: "the fact" });
    failDeleteAt(memoryPath("old-name.md"));

    expect(() =>
      renameMemory("old-name", {
        name: "new-name",
        description: "d",
        body: "the fact",
      }),
    ).toThrow(/Saved "new-name" but couldn't remove "old-name".*both exist/);

    expect(existsSync(memoryPath("old-name.md"))).toBe(true);
    expect(existsSync(memoryPath("new-name.md"))).toBe(true);

    const index = readIndex();

    expect(index).toContain("old-name");
    expect(index).toContain("new-name");
  });
});

describe("memory routes when the file can't be deleted", () => {
  let server: MarkdownRouteServer;
  let base = "";

  beforeAll(async () => {
    server = await startMarkdownRouteServer(registerMemoryCollectionRoutes);
    base = `${server.baseUrl}/memory`;
  });

  afterAll(async () => {
    await server.close();
  });

  it("DELETE answers 500 with the reason", async () => {
    rememberMemory({ name: "locked", description: "d", body: "b" });
    failDeleteAt(memoryPath("locked.md"));

    const res = await fetch(`${base}/locked`, { method: "DELETE" });

    expect(res.status).toBe(500);
    expect(await errorOf(res)).toMatch(/Couldn't delete memory "locked"/);
  });

  it("rename answers 500 and names both files' state", async () => {
    rememberMemory({ name: "old-name", description: "d", body: "b" });
    failDeleteAt(memoryPath("old-name.md"));

    const res = await putJson(`${base}/old-name/rename`, {
      newName: "new-name",
      description: "d",
      content: "b",
    });

    expect(res.status).toBe(500);
    expect(await errorOf(res)).toMatch(/both exist/);
  });
});
