// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { DatabaseSync } from "node:sqlite";

/**
 * Open a writable test DB that never waits on the disk. By default every
 * insert outside a transaction is its own commit that syncs to disk, and on a
 * slow CI disk a fixture's few dozen inserts took over 10 s. These settings
 * last only for this connection, so every writable test DB must open here.
 *
 * @param path - DB file to open or create
 * @returns The open DB
 */
export function openFixtureDb(path: string): DatabaseSync {
  const db = new DatabaseSync(path);

  db.exec("PRAGMA journal_mode = MEMORY; PRAGMA synchronous = OFF;");

  return db;
}
