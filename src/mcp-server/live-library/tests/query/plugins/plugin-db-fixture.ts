// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, afterEach, beforeAll, beforeEach, vi } from "vitest";
import { listBrowserPlugins } from "../../../../rpc/remote-script/browser/browser-plugins.ts";
import {
  findLiveFilesDbPath,
  findLivePluginsDbPath,
} from "../../../live-db-path.ts";
import { openFixtureDb } from "../../fixtures/open-fixture-db.ts";

// [name, vendor, enabled, dev_identifier, module path, folder on (default 1)]
export type PluginSeed = [
  string,
  string | null,
  number,
  string,
  string,
  number?,
];

/**
 * Build a plug-in database with the plugins, plugin_modules and plugin_domains
 * tables, as Live 12.3 has them. Each module gets one folder entry.
 *
 * @param dir - Folder to put it in
 * @param seeds - The plug-ins to put in it
 * @param withModules - false leaves out plugin_modules (older Live layouts)
 * @returns The database path
 */
export function buildPluginDb(
  dir: string,
  seeds: PluginSeed[],
  withModules: boolean,
): string {
  const dbPath = join(dir, withModules ? "Live-plugins-1.db" : "Live-old.db");
  const db = openFixtureDb(dbPath);

  db.exec(
    `CREATE TABLE plugins (name TEXT, vendor TEXT, enabled INTEGER,
       dev_identifier TEXT, module_id INTEGER, version TEXT,
       scanstate INTEGER, subcategories TEXT);
     CREATE TABLE ${withModules ? "plugin_modules" : "other"}
       (module_id INTEGER PRIMARY KEY AUTOINCREMENT, path TEXT);`,
  );

  if (withModules) {
    db.exec(
      `CREATE TABLE plugin_domains (id TEXT, module_id INTEGER, relpath TEXT,
         enabled INTEGER)`,
    );

    const addModule = db.prepare(
      "INSERT INTO plugin_modules (path) VALUES (?)",
    );
    const addDomain = db.prepare(
      "INSERT INTO plugin_domains VALUES ('local', ?, NULL, ?)",
    );
    const addPlugin = db.prepare(
      `INSERT INTO plugins (name, vendor, enabled, dev_identifier, module_id)
       VALUES (?, ?, ?, ?, ?)`,
    );
    const ids = new Map<string, number>();

    for (const [name, vendor, enabled, devId, path, folderOn = 1] of seeds) {
      let id = ids.get(path);

      if (id == null) {
        id = Number(addModule.run(path).lastInsertRowid);
        addDomain.run(id, folderOn);
        ids.set(path, id);
      }

      addPlugin.run(name, vendor, enabled, devId, id);
    }
  }

  db.close();

  return dbPath;
}

/**
 * Make a temp folder before a suite's tests and remove it after.
 *
 * @param prefix - Start of the folder's name
 * @returns A function giving the folder's path (valid once the tests run)
 */
export function useTempDir(prefix: string): () => string {
  let dir = "";

  beforeAll(() => {
    dir = mkdtempSync(join(tmpdir(), prefix));
  });

  afterAll(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  return () => dir;
}

/**
 * Before each test, point the mocked plug-in sources at a database, with no
 * files database and no browser plug-ins; clear the mocks after. The suite must
 * `vi.mock` `live-db-path.ts` and `browser-plugins.ts`.
 *
 * @param getDb - Gives the plug-in database path (read when each test starts)
 */
export function useMockedPluginSources(getDb: () => string): void {
  beforeEach(() => {
    vi.mocked(findLivePluginsDbPath).mockResolvedValue(getDb());
    vi.mocked(findLiveFilesDbPath).mockResolvedValue(null);
    vi.mocked(listBrowserPlugins).mockResolvedValue([]);
  });

  afterEach(() => {
    vi.clearAllMocks();
  });
}
