// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

/**
 * E2E tests for ppal-library tool.
 *
 * The search action queries Live's Library.db on the Node side. Its contents
 * vary by machine, so tests assert on envelope shape and invariants rather
 * than specific items. Live's Core Library ships with every install, so it is
 * the one source tests can rely on.
 *
 * Run with: npm run e2e:mcp -- ppal-library
 */
import { readdir } from "node:fs/promises";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { liveDatabaseDir } from "#src/mcp-server/live-library/live-db-path.ts";
import { openLiveDb } from "#src/mcp-server/live-library/live-db.ts";
import {
  COUNTED_FOR_TAG,
  IN_A_PLACE,
} from "#src/mcp-server/live-library/query/candidate-query.ts";
import {
  getToolErrorMessage,
  isToolError,
  parseToolResult,
  setupMcpTestContext,
} from "../../mcp-test-helpers";
import { readLiveVersion } from "../helpers/server-capability-test-helpers";
import { LIVE_12_3 } from "../../e2e-test-set.ts";

const ctx = setupMcpTestContext({ once: true });

/**
 * A search item as returned: `name` and `folder` are the path's last two
 * segments, `useCount` is 0, and `kind` and `source` are the search's own
 * filters, so each is left off when it says nothing new.
 */
interface LibraryItem {
  name?: string;
  path: string;
  kind?: string | null;
  subtype?: "midi" | "audio";
  tags: string[];
  useCount?: number;
  source?: string | null;
  folder?: string;
}

interface LibrarySearchResult {
  items: LibraryItem[];
  dbAvailable?: boolean;
  detail?: string;
  /** Set when the default left matching plug-in preset folder files out. */
  note?: string;
}

interface LibraryListTagsResult {
  tags: Array<{ name: string; count: number }>;
  dbAvailable?: boolean;
  detail?: string;
}

interface LibrarySimilarItem extends LibraryItem {
  distance: number;
}

interface LibraryFindSimilarResult {
  seed: { path: string; found: boolean };
  items: LibrarySimilarItem[];
  dbAvailable?: boolean;
  detail?: string;
}

interface LibraryFindDuplicatesResult {
  groups: Array<{ count: number; items: LibraryItem[] }>;
  dbAvailable?: boolean;
  detail?: string;
}

type LibraryArgs = Record<string, string | number | undefined>;

async function callLibrary(args: LibraryArgs = {}): Promise<unknown> {
  return ctx.client!.callTool({ name: "ppal-library", arguments: args });
}

async function search(args: LibraryArgs = {}): Promise<LibrarySearchResult> {
  return parseToolResult<LibrarySearchResult>(await callLibrary(args));
}

async function listTags(
  args: LibraryArgs = {},
): Promise<LibraryListTagsResult> {
  return parseToolResult<LibraryListTagsResult>(
    await callLibrary({ action: "list-tags", ...args }),
  );
}

async function findSimilar(
  args: LibraryArgs = {},
): Promise<LibraryFindSimilarResult> {
  return parseToolResult<LibraryFindSimilarResult>(
    await callLibrary({ action: "find-similar", ...args }),
  );
}

async function findDuplicates(
  args: LibraryArgs = {},
): Promise<LibraryFindDuplicatesResult> {
  return parseToolResult<LibraryFindDuplicatesResult>(
    await callLibrary({ action: "find-duplicates", ...args }),
  );
}

/**
 * An item's file name, read off its path (items carry no `name`).
 * @param item - A search item
 * @returns The path's last segment
 */
function fileName(item: LibraryItem): string {
  return item.path.split("/").at(-1) ?? "";
}

/** A filter every search here sends, since a search with none is refused. */
const SOME = { query: "a" };

/**
 * Run one search for plug-in preset folder items, and the same one without
 * asking for them.
 * @returns Both results
 */
async function searchWithAndWithoutPresetFolders(): Promise<{
  asked: LibrarySearchResult;
  result: LibrarySearchResult;
}> {
  return {
    asked: await search({ ...SOME, source: "preset-folder", limit: 1 }),
    result: await search({ ...SOME, limit: 200 }),
  };
}

/** Live's database directory, or null on a platform that has none. */
const DB_DIR = liveDatabaseDir();

/** Tags to compare. Small enough to stay well inside the tool's limit clamp. */
const TAG_LIMIT = 25;

/**
 * The highest-numbered `Live-files-*.db` belonging to a Live major.
 *
 * @param major - Live major version
 * @returns Absolute path, or null when that major has no DB here
 */
async function filesDbForMajor(major: number): Promise<string | null> {
  if (DB_DIR == null) {
    return null;
  }

  const entries = await readdir(DB_DIR).catch(() => []);
  const versions = entries
    .map((name) =>
      Number.parseInt(/^Live-files-(\d+)\.db$/.exec(name)?.[1] ?? "", 10),
    )
    // The leading digits of the DB number are the major (12300 -> 12).
    .filter((version) => Math.floor(version / 1000) === major)
    .toSorted((a, b) => b - a);
  const best = versions[0];

  return best == null ? null : join(DB_DIR, `Live-files-${best}.db`);
}

/**
 * Read the top tags straight from a DB file, the way list-tags.ts does.
 *
 * @param dbPath - Absolute path to a Live files DB
 * @returns Tags with counts, ordered count desc then name asc
 */
async function readTagsDirectly(
  dbPath: string,
): Promise<Array<{ name: string; count: number }>> {
  const db = await openLiveDb(dbPath);

  try {
    const rows = db
      .prepare(
        `SELECT kw.name AS name, COUNT(*) AS cnt
         FROM keywords k
         JOIN files kw ON kw.file_id = k.keyw_id
         JOIN files f ON f.file_id = k.file_id
         WHERE ${IN_A_PLACE} AND ${COUNTED_FOR_TAG}
         GROUP BY k.keyw_id
         ORDER BY cnt DESC, kw.name ASC
         LIMIT ?`,
      )
      .all(TAG_LIMIT) as unknown as Array<{ name: string; cnt: number }>;

    return rows.map((row) => ({ name: row.name, count: row.cnt }));
  } finally {
    db.close();
  }
}

describe("ppal-library", () => {
  describe.skipIf(LIVE_12_3)("result envelope", () => {
    it("returns search envelope with dbAvailable=true and items array", async () => {
      const result = await search(SOME);

      expect(result.dbAvailable).toBe(true);
      expect(Array.isArray(result.items)).toBe(true);
    });

    it("returns listTags envelope with dbAvailable=true and tags array", async () => {
      const result = await listTags();

      expect(result.dbAvailable).toBe(true);
      expect(Array.isArray(result.tags)).toBe(true);
    });

    it("listTags entries have a non-empty name, positive count, and count-desc order", async () => {
      const result = await listTags({ limit: 5 });

      expect(result.dbAvailable).toBe(true);
      expect(result.tags.length).toBeGreaterThan(0);
      expect(result.tags.length).toBeLessThanOrEqual(5);

      for (const tag of result.tags) {
        expect(typeof tag.name).toBe("string");
        expect(tag.name.length).toBeGreaterThan(0);
        expect(tag.count).toBeGreaterThan(0);
      }

      const counts = result.tags.map((t) => t.count);
      const sortedDesc = counts.toSorted((a, b) => b - a);

      expect(counts).toStrictEqual(sortedDesc);
    });
  });

  describe.skipIf(LIVE_12_3)("DB filters", () => {
    it("kind filter only returns items of that kind", async ({ skip }) => {
      const result = await search({ kind: "midi" });

      skip(result.items.length === 0, "no MIDI items in the library");

      // kind:midi covers .mid files (kind "midi") plus MIDI Live clips, which
      // keep their file-format kind "live-clip" qualified by subtype "midi".
      for (const item of result.items) {
        // The search's own kind is left off, so no kind here means midi.
        const isMidi =
          item.kind == null ||
          item.kind === "midi" ||
          (item.kind === "live-clip" && item.subtype === "midi");

        expect(isMidi).toBe(true);
      }
    });

    it("source builtin returns Core Library items", async () => {
      const result = await search({ source: "builtin", query: "kick" });

      expect(result.dbAvailable).toBe(true);
      expect(result.items.length).toBeGreaterThan(0);

      // The filter's own source is left off every item.
      for (const item of result.items) {
        expect(item.source).toBeUndefined();
      }
    });

    it("finds an item by a query that differs from its name only by spaces", async () => {
      const [first] = (await search({ source: "builtin", query: "kick" }))
        .items;
      const name = fileName(first!);
      const respelled = name.includes(" ")
        ? name.replaceAll(" ", "")
        : `${name.slice(0, 1)} ${name.slice(1)}`;
      const found = await search({
        source: "builtin",
        query: respelled,
        limit: 200,
      });

      expect(found.items.map(fileName)).toContain(name);
    });

    it("source filter only returns items from that source", async ({
      skip,
    }) => {
      const result = await search({ source: "user" });

      skip(result.items.length === 0, "no user-library items");

      // The filter's own source is left off every item.
      for (const item of result.items) {
        expect(item.source).toBeUndefined();
      }
    });

    it("source preset-folder only returns plug-in preset folder items", async ({
      skip,
    }) => {
      const result = await search({ source: "preset-folder", limit: 20 });

      skip(result.items.length === 0, "no plug-in preset folder items");

      for (const item of result.items) {
        expect(item.source).toBeUndefined();
      }
    });

    it("leaves plug-in preset folder items out unless asked", async ({
      skip,
    }) => {
      const { asked, result } = await searchWithAndWithoutPresetFolders();

      skip(result.items.length === 0, "no library items match the query");

      for (const item of result.items) {
        expect(item.source).not.toBe("preset-folder");
      }

      expect(asked.note).toBeUndefined();
    });

    // Only machines with plug-in sample libraries have anything to report.
    it("says how many plug-in preset folder items it left out", async ({
      skip,
    }) => {
      const { asked, result } = await searchWithAndWithoutPresetFolders();

      skip(result.items.length === 0, "no library items match the query");
      skip(asked.items.length === 0, "no plug-in preset folder items match");

      expect(result.note).toMatch(
        /^\d+ matching files? in plug-in preset folders left out; source: preset-folder includes them$/,
      );
    });

    it("has no note when no plug-in preset folder items were left out", async ({
      skip,
    }) => {
      const { asked, result } = await searchWithAndWithoutPresetFolders();

      skip(result.items.length === 0, "no library items match the query");
      skip(asked.items.length > 0, "plug-in preset folder items match");

      expect(result.note).toBeUndefined();
    });

    // A drum kit is an .adg, so a preset search for one finds nothing.
    it("points an empty preset search at the racks that match", async ({
      skip,
    }) => {
      const racks = await search({ kind: "device-group", limit: 1 });
      const rack = racks.items[0];

      skip(rack == null, "no racks in the library to point at");

      const query = fileName(rack!).replace(/\.adg$/i, "");
      const result = await search({ kind: "preset", query });

      // A preset named like a rack could exist and make this search non-empty.
      skip(result.items.length > 0, "a preset shares the rack's name");

      // A multi-word rack name adds a hint after a "; ".
      expect(result.note).toMatch(
        /^\d+ matching racks? \(\.adg\) (is|are) kind device-group(;|$)/,
      );
    });

    it("tags filter returns items containing the requested tag (case-insensitive)", async ({
      skip,
    }) => {
      const tagsResult = await listTags({ limit: 10 });

      skip(
        !tagsResult.dbAvailable || tagsResult.tags.length === 0,
        "no tags on this machine",
      );

      const tagName = tagsResult.tags[0]!.name;
      const result = await search({ tags: tagName.toUpperCase() });

      // Items default to kind=audio, so the tag may match none.
      skip(result.items.length === 0, "no audio items carry the first tag");

      const lower = tagName.toLowerCase();

      for (const item of result.items) {
        expect(item.tags.map((t) => t.toLowerCase())).toContain(lower);
      }
    });
  });

  describe.skipIf(LIVE_12_3)("sort & limit", () => {
    it("limit caps the number of returned items", async () => {
      const result = await search({ ...SOME, limit: 1 });

      expect(result.items.length).toBeLessThanOrEqual(1);
    });

    it("name sort returns items alphabetically", async ({ skip }) => {
      const result = await search({ ...SOME, sort: "name", limit: 50 });

      skip(result.items.length < 2, "needs two or more items to order");

      for (let i = 1; i < result.items.length; i++) {
        const prev = fileName(result.items[i - 1]!).toLowerCase();
        const curr = fileName(result.items[i]!).toLowerCase();

        expect(prev.localeCompare(curr)).toBeLessThanOrEqual(0);
      }
    });

    it("default sort (use-count desc) is deterministic across repeated calls", async () => {
      const a = await search({ ...SOME, limit: 20 });
      const b = await search({ ...SOME, limit: 20 });

      expect(a.items.map((i) => i.path)).toStrictEqual(
        b.items.map((i) => i.path),
      );
    });
  });

  describe.skipIf(LIVE_12_3)("findDuplicates (audio fingerprint)", () => {
    it("returns duplicate groups of byte-identical audio, largest first", async () => {
      const result = await findDuplicates();

      expect(result.dbAvailable).toBe(true);
      expect(Array.isArray(result.groups)).toBe(true);

      for (const group of result.groups) {
        // A group is a real duplicate set: at least two members, count matches.
        expect(group.count).toBeGreaterThanOrEqual(2);
        expect(group.items.length).toBe(group.count);
      }

      const counts = result.groups.map((g) => g.count);

      expect(counts).toStrictEqual(counts.toSorted((a, b) => b - a));
    });
  });

  describe.skipIf(LIVE_12_3)("findSimilar (audio similarity)", () => {
    it("ranks candidates by distance to a fingerprinted seed", async ({
      skip,
    }) => {
      // Any file in a duplicate group is guaranteed to have a fingerprint, so
      // it's a reliable seed regardless of which Library.db this machine has.
      const dups = await findDuplicates();
      const seedCopies = dups.groups[0]?.items.map((i) => i.path) ?? [];
      const seedPath = seedCopies[0];

      skip(
        seedPath == null,
        "no duplicate samples on this machine to seed from",
      );

      const result = await findSimilar({ similarTo: seedPath! });

      expect(result.dbAvailable).toBe(true);
      expect(result.seed).toStrictEqual({ path: seedPath, found: true });

      const distances = result.items.map((i) => i.distance);

      expect(distances.every((d) => d >= 0)).toBe(true);
      expect(distances).toStrictEqual(distances.toSorted((a, b) => a - b));
      // Neither the seed nor its identical copies are in its own results.
      expect(result.items.some((i) => seedCopies.includes(i.path))).toBe(false);
    });

    it("reports a seed that isn't in the library without throwing", async () => {
      const result = await findSimilar({
        similarTo: "/no/such/seed/file.wav",
      });

      expect(result.seed.found).toBe(false);
      expect(result.items).toStrictEqual([]);
      expect(typeof result.detail).toBe("string");
    });

    it("reports a missing similarTo arg without throwing", async () => {
      const result = await findSimilar();

      expect(result.seed.found).toBe(false);
      expect(result.detail).toContain("similarTo");
    });
  });

  describe("action validation", () => {
    it("rejects unknown actions with an error", async () => {
      const result = await callLibrary({ action: "bogus" });

      expect(isToolError(result)).toBe(true);
    });

    // With no action this used to run a plain search and return unrelated
    // samples, with no distance and nothing said.
    it("refuses similarTo without find-similar instead of searching", async () => {
      const result = await callLibrary({ similarTo: "/no/such/seed/file.wav" });

      expect(isToolError(result)).toBe(true);
      expect(getToolErrorMessage(result)).toBe(
        'Error: similarTo is only for action "find-similar"; this call has action "search". Change the action or drop similarTo.',
      );
    });
  });

  // Live keeps one files DB per major and only refreshes the one belonging to
  // the install that is running. A lookup that picked another major's DB —
  // higher-numbered, or newer on disk — would read stale tags here.
  describe.skipIf(DB_DIR == null || LIVE_12_3)("database selection", () => {
    it("reads the running Live major's files database", async ({ skip }) => {
      const major = Number.parseInt(await readLiveVersion(ctx.client!), 10);
      const dbPath = await filesDbForMajor(major);

      skip(
        dbPath == null,
        `no Live-files DB for Live ${major} on this machine`,
      );

      const expected = await readTagsDirectly(dbPath!);
      const result = await listTags({ limit: TAG_LIMIT });

      expect(result.dbAvailable).toBe(true);
      expect(result.tags).toStrictEqual(expected);
    });
  });
});
