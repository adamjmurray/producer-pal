// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// A query typed with a space the name doesn't have, or without one it does:
// matched ignoring spaces, but only when nothing matches it as typed.

import { describe, expect, it, vi } from "vitest";
import { fourCC } from "../../../library-filters.ts";
import { librarySearch } from "../../../query/library-search.ts";
import { setupLibraryFixtureLifecycle } from "../../fixtures/library-fixture.ts";

vi.mock(import("../../../live-db-path.ts"), () => ({
  findLiveFilesDbPath: vi.fn(),
  findLivePluginsDbPath: vi.fn(),
  liveDatabaseDir: vi.fn(),
}));

const dbPathMod = await import("../../../live-db-path.ts");

/**
 * @param args - The search
 * @returns The names it found, sorted
 */
async function namesFound(
  args: Parameters<typeof librarySearch>[0],
): Promise<string[]> {
  const result = await librarySearch({ kind: "audio", ...args });

  return result.items.map((item) => item.name).toSorted();
}

describe("librarySearch with a query that differs by spaces", () => {
  // Two user samples whose names differ only by a space.
  setupLibraryFixtureLifecycle(dbPathMod, (db) => {
    const insert = db.prepare(
      `INSERT INTO files (file_id, parent_id, file_type, file_kind, name, use_count, mod_date, device_type, place_id)
       VALUES (?, 100, ?, 4, ?, 0, 0, 0, 100)`,
    );

    insert.run(990001, fourCC("wav-"), "Deep Tom.wav");
    insert.run(990002, fourCC("wav-"), "DeepTom.wav");
  });

  it("finds a name typed with a space it doesn't have", async () => {
    expect(await namesFound({ query: "user _kick" })).toStrictEqual([
      "user_kick.aif",
    ]);
  });

  it("finds a name typed without a space it has", async () => {
    expect(
      await namesFound({ query: "EQEight", kind: "plugin" }),
    ).toStrictEqual(["EQ Eight.vst3"]);
  });

  it("keeps the wildcard", async () => {
    expect(await namesFound({ query: "us er*k ick" })).toStrictEqual([
      "user_kick.aif",
    ]);
  });

  it("finds only the name as typed when two differ only by spaces", async () => {
    expect(await namesFound({ query: "deep tom" })).toStrictEqual([
      "Deep Tom.wav",
    ]);
    expect(await namesFound({ query: "deeptom" })).toStrictEqual([
      "DeepTom.wav",
    ]);
  });

  it("finds both for a spelling that is neither", async () => {
    expect(await namesFound({ query: "de eptom" })).toStrictEqual([
      "Deep Tom.wav",
      "DeepTom.wav",
    ]);
  });

  it("matches every page of one search the same way", async () => {
    const first = await librarySearch({
      kind: "audio",
      query: "de eptom",
      sort: "name",
      limit: 1,
    });

    expect(first.items.map((item) => item.name)).toStrictEqual([
      "Deep Tom.wav",
    ]);
    expect(first.more).toBe(1);
    expect(
      await namesFound({
        query: "de eptom",
        sort: "name",
        limit: 1,
        offset: 1,
      }),
    ).toStrictEqual(["DeepTom.wav"]);
    // Past the one match as typed: empty, not the other spelling.
    expect(
      await namesFound({ query: "deep tom", limit: 1, offset: 1 }),
    ).toStrictEqual([]);
  });

  it("finds nothing for a query of only spaces and wildcards", async () => {
    expect(await namesFound({ query: " \t" })).toStrictEqual([]);
    expect(await namesFound({ query: "\t*\t" })).toStrictEqual([]);
  });

  it("still applies the other filters", async () => {
    expect(
      await namesFound({ query: "de eptom", source: "pack" }),
    ).toStrictEqual([]);
  });
});
