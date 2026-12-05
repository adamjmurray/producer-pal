// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { existsSync } from "node:fs";

/**
 * Keep one row per plug-in. The same plug-in installed in two folders has two
 * rows with one `dev_identifier`. Rows with different identifiers, or none, are
 * different plug-ins and all stay.
 *
 * @param rows - Plug-in rows
 * @returns One row per identifier, in input order
 */
export function distinctPlugins<
  T extends { dev_identifier: string | null; path: string | null },
>(rows: T[]): T[] {
  const kept = new Map<string, T>();

  for (const row of rows) {
    const id = row.dev_identifier;
    const current = id == null ? undefined : kept.get(id);

    if (id != null && (current == null || preferred(row, current))) {
      kept.set(id, row);
    }
  }

  return rows.filter(
    (row) => row.dev_identifier == null || kept.get(row.dev_identifier) === row,
  );
}

/**
 * Prefer a copy whose file is there, then the first path in sort order (no
 * path last). Which copy Live itself uses is unknown; sorting just keeps the
 * choice from depending on the database's row order.
 *
 * @param row - A copy
 * @param current - The copy kept so far
 * @returns Whether `row` should replace `current`
 */
function preferred(
  row: { path: string | null },
  current: { path: string | null },
): boolean {
  const there = onDisk(row);

  if (there !== onDisk(current)) {
    return there;
  }

  return row.path != null && (current.path == null || row.path < current.path);
}

function onDisk(row: { path: string | null }): boolean {
  return row.path != null && existsSync(row.path);
}
