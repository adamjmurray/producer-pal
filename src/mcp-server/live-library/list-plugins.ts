// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

/**
 * List installed audio plugins (VST / VST3 / AU) that Live knows about,
 * read from Live's plugin SQLite database.
 *
 * DB selection (Live version branching):
 *  - Live 12.3+ keeps a separate `Live-plugins-*.db` carrying the plugin
 *    tables. If `findLivePluginsDbPath()` returns a path, query it.
 *  - Live 11 / 12.0–12.1 store the plugin tables INSIDE the main
 *    `Live-files-*.db`. When no separate plugins DB exists we fall back to the
 *    active files DB, but only if it actually carries a `plugins` table — a
 *    table-presence probe is the robust signal (the schema-version row is not
 *    a reliable discriminator across these releases).
 *
 * SCHEMA NOTE: Verified against a real Live 12.3 install (2026-05-25,
 * Live-plugins-1.db). The `plugins` table and every selected column
 * (`name, vendor, version, scanstate, enabled, dev_identifier`) exist; all 339
 * scanned plugins had `enabled = 1` (the filter hides nothing) and
 * dev_identifier was `device:<format>:<category>:<id>` with vst3/vst formats and
 * instr/audiofx tokens covering 100% of rows. We only SELECT the columns we need
 * so a v1-shaped DB (without the v2 ARA columns) works identically. Still
 * unexercised: AU-format plugins (none installed) and the Live 11 / 12.0–12.1
 * files-DB fallback (this install ships a separate plugins DB) — the table probe
 * keeps the fallback safe. We also SELECT the `subcategories` column (verified
 * present, e.g. "Instrument", "Fx|Delay") for finer genre tags; if an older
 * Live's inline plugins table lacks it, the SELECT throws and the try/catch
 * below degrades to dbAvailable:false rather than dumping a raw error.
 *
 * Read-only: SELECT statements only. Never write SQL, never ATTACH.
 */

import { type DatabaseSync } from "node:sqlite";
import {
  type BrowserPlugin,
  listBrowserPlugins,
} from "../rpc/remote-script/browser/browser-plugins.ts";
import { stalenessNote } from "./db-staleness.ts";
import {
  clampLibraryLimit,
  DEFAULT_LIBRARY_LIMIT,
  type ListPluginsArgs,
  type ListPluginsResult,
  type PluginCategory,
  type PluginFormat,
  type PluginItem,
} from "./library-types.ts";
import { findLiveFilesDbPath, findLivePluginsDbPath } from "./live-db-path.ts";
import { openLiveDb } from "./live-db.ts";
import { unknownCategoryNote } from "./query/notes/unknown-category-note.ts";
import { distinctPlugins } from "./query/plugins/distinct-plugins.ts";
import { filterPlugins } from "./query/plugins/filter-plugins.ts";
import { mergeBrowserPlugins } from "./query/plugins/merge-browser-plugins.ts";
import { pluginFolderFilter } from "./query/plugins/plugin-folder-filter.ts";
import { errorMessage } from "#src/shared/error-message.ts";

/** Name of the plugin table in Live's DB (per spike notes — see file header). */
const PLUGINS_TABLE = "plugins";

interface PluginRow {
  name: string;
  vendor: string | null;
  version: string | null;
  // scanstate meaning is uncertain per the spike; selected so a future
  // refinement can use it, but deliberately NOT filtered on.
  scanstate: number | null;
  enabled: number | null;
  subcategories: string | null;
  dev_identifier: string | null;
  /** The plug-in's file, or null when the DB has no plugin_modules table. */
  path: string | null;
}

/**
 * List installed plugins Live knows about, with optional filtering.
 *
 * @param args - Filter parameters (name/vendor substrings, format, category)
 * @returns Result with plugin items, plus dbAvailable flag for graceful
 *   fallback when no plugin source DB is installed. The browser's plug-ins
 *   still list then, without version or category.
 */
export async function listPlugins(
  args: ListPluginsArgs = {},
): Promise<ListPluginsResult> {
  // Live's DB lags behind new installs, but its browser doesn't. It never
  // throws, so it is asked first: its list survives a DB that can't be read.
  const browserPlugins = await listBrowserPlugins();
  let failure: string;

  // Guard the entire DB-selection + open + query path: selectPluginDb probes
  // the files DB (Live 11 / 12.0–12.1 fallback), which can throw if openLiveDb
  // fails on a corrupt/inaccessible file. The plugin schema is also the
  // least-verified part of the library cluster (one real install), so any
  // throw — including from DB selection — degrades to dbAvailable:false rather
  // than dumping a raw error to the LLM.
  try {
    const source = await selectPluginDb();

    if (!source) {
      failure = "Live plugin database not found";
    } else {
      return await listFromDb(source, browserPlugins, args);
    }
  } catch (error) {
    failure = `Failed to read Live plugin database: ${errorMessage(error)}`;
  }

  // No readable DB: the browser's plug-ins still list, without version or
  // category. Without the browser too there is nothing to list.
  return {
    dbAvailable: false,
    ...listResult([], browserPlugins, args),
    detail: failure,
  };
}

/**
 * List from the plug-in DB at `source`, merged with the browser's list when
 * there is one.
 *
 * @param source - Path of the DB holding the plugin table
 * @param browserPlugins - The browser's plug-ins, or null when it can't answer
 * @param args - Filter parameters
 * @returns The result
 */
async function listFromDb(
  source: string,
  browserPlugins: BrowserPlugin[] | null,
  args: ListPluginsArgs,
): Promise<ListPluginsResult> {
  // Without the browser (remote script unavailable) the DB may be stale, and
  // says so.
  const stale =
    browserPlugins == null ? await stalenessNote(source) : undefined;
  const db = await openLiveDb(source);

  try {
    // Every scanned plug-in has enabled = 1 (Live 12.3), even in a folder
    // switched off in Live's settings: the folder filter hides those.
    // Older databases may lack either column: list without paths then.
    const withPath =
      hasColumn(db, PLUGINS_TABLE, "module_id") &&
      hasColumn(db, "plugin_modules", "path");
    const rows = db
      .prepare(
        `SELECT p.name, p.vendor, p.version, p.scanstate, p.enabled,
                p.subcategories, p.dev_identifier,
                ${withPath ? "m.path" : "NULL AS path"}
         FROM ${PLUGINS_TABLE} p
         ${withPath ? "LEFT JOIN plugin_modules m ON m.module_id = p.module_id" : ""}
         WHERE p.enabled = 1 ${pluginFolderFilter(db, "p")}
         ORDER BY p.name COLLATE NOCASE ASC`,
      )
      .all() as unknown as PluginRow[];
    // A plug-in installed in two folders has a row for each.
    const plugins = distinctPlugins(rows).map(buildPluginItem);

    return {
      dbAvailable: true,
      ...(stale && { stalenessNote: stale }),
      ...listResult(plugins, browserPlugins, args),
    };
  } finally {
    db.close();
  }
}

/**
 * Filter and trim the plug-ins to list: the browser's, with what the DB knows
 * about each, else the DB's alone.
 *
 * @param dbPlugins - Plug-ins read from the DB (none when it can't be read)
 * @param browserPlugins - The browser's plug-ins, or null when it can't answer
 * @param args - Filter parameters
 * @returns The plugins, and `more` and `note` when they apply
 */
function listResult(
  dbPlugins: PluginItem[],
  browserPlugins: BrowserPlugin[] | null,
  args: ListPluginsArgs,
): Pick<ListPluginsResult, "plugins" | "more" | "note"> {
  const limit = clampLibraryLimit(args.limit, DEFAULT_LIBRARY_LIMIT);
  const { matches, unknownCategoryLeftOut } = filterPlugins(
    browserPlugins == null
      ? dbPlugins
      : mergeBrowserPlugins(dbPlugins, browserPlugins),
    args,
  );
  const note = unknownCategoryNote(unknownCategoryLeftOut);
  const more = matches.length - limit;

  return {
    plugins: matches.slice(0, limit),
    ...(more > 0 && { more }),
    ...(note != null && { note }),
  };
}

/**
 * Choose which DB to read plugins from. Prefers a separate
 * `Live-plugins-*.db` (Live 12.3+). Falls back to the active files DB only
 * when it actually carries the `plugins` table (Live 11 / 12.0–12.1).
 *
 * @returns Absolute path to a DB containing plugin tables, or null if none.
 */
export async function selectPluginDb(): Promise<string | null> {
  const pluginsDbPath = await findLivePluginsDbPath();

  if (pluginsDbPath != null) {
    return pluginsDbPath;
  }

  const filesDbPath = await findLiveFilesDbPath();

  if (filesDbPath == null) {
    return null;
  }

  // Probe the files DB: only Live 11 / 12.0–12.1 carry the plugin tables here.
  const db = await openLiveDb(filesDbPath);

  try {
    return hasTable(db, PLUGINS_TABLE) ? filesDbPath : null;
  } finally {
    db.close();
  }
}

/**
 * Probe whether the given DB has a table. A `plugins` table is the robust
 * signal that the files DB carries the plugin tables (the schema `version` row
 * isn't a reliable discriminator).
 *
 * @param db - Open database handle
 * @param name - Table name
 * @returns true if the table exists
 */
function hasTable(db: DatabaseSync, name: string): boolean {
  const row = db
    .prepare(
      "SELECT name FROM sqlite_master WHERE type='table' AND name=? LIMIT 1",
    )
    .get(name) as { name: string } | undefined;

  return row != null;
}

/**
 * Build a public PluginItem from a raw row, deriving format and category
 * from the dev_identifier.
 *
 * @param row - Raw plugin row
 * @returns Public PluginItem
 */
function buildPluginItem(row: PluginRow): PluginItem {
  return {
    name: row.name,
    vendor: row.vendor ?? null,
    version: row.version ?? null,
    format: deriveFormat(row.dev_identifier),
    category: deriveCategory(row.dev_identifier),
    subcategories: parseSubcategories(row.subcategories),
  };
}

/**
 * Derive the plugin format from a `dev_identifier` URI.
 *
 * Documented shape (per spike notes): `device:<format>:<category>:...`, e.g.
 * `device:vst3:instr:Operator` or `device:au:audiofx:...`. We read the second
 * colon-delimited segment and map it to a public format. Parsing is defensive:
 * an unknown/missing scheme yields null rather than throwing.
 *
 * @param devIdentifier - Raw dev_identifier, possibly null
 * @returns Derived PluginFormat, or null when undeterminable
 */
export function deriveFormat(
  devIdentifier: string | null,
): PluginFormat | null {
  const scheme = schemeSegment(devIdentifier);

  if (scheme === "vst3") {
    return "VST3";
  }

  if (scheme === "vst") {
    return "VST";
  }

  if (scheme === "au") {
    return "AU";
  }

  return null;
}

/**
 * Derive the device category from a `dev_identifier` URI. We look across all
 * colon-delimited segments for a known category token (Live places it after
 * the format segment, e.g. `device:vst3:instr:...`), so this stays robust to
 * the exact position. Returns "instrument" or "audiofx" only when a recognized
 * token is present; an unparseable identifier, a missing scheme, or a scheme
 * with no known category token all yield null (we don't guess a default). The
 * instr/audiofx tokens covered 100% of rows on a real Live 12.3 DB (2026-05-25).
 *
 * @param devIdentifier - Raw dev_identifier, possibly null
 * @returns Derived PluginCategory, or null when undeterminable
 */
export function deriveCategory(
  devIdentifier: string | null,
): PluginCategory | null {
  const scheme = schemeSegment(devIdentifier);

  // Without a recognizable format scheme we can't trust the rest of the URI.
  if (scheme == null) {
    return null;
  }

  const segments = (devIdentifier as string).toLowerCase().split(":");

  // Recognized category tokens. A scheme with none of these yields null rather
  // than a guessed default (see docstring).
  if (segments.some((seg) => seg === "instr" || seg === "instrument")) {
    return "instrument";
  }

  if (
    segments.some(
      (seg) => seg === "audiofx" || seg === "audio_fx" || seg === "fx",
    )
  ) {
    return "audiofx";
  }

  return null;
}

/** Leading `subcategories` segments that merely restate the device category. */
const CATEGORY_SUBCATEGORY_TOKENS = new Set(["fx", "instrument"]);

/**
 * Parse Live's pipe-delimited `subcategories` column into genre/role tags.
 *
 * Live stores e.g. `Fx|Delay|Reverb` or `Instrument|Synth`; the leading segment
 * just restates the device category, so we drop it when it's a recognized
 * category token (Fx / Instrument) and keep the rest. A null/empty value (common
 * for VST2-format plugins) or a column with only the category token yields [].
 * Original casing is preserved; only the drop test is case-insensitive.
 *
 * @param raw - Raw subcategories column value, possibly null
 * @returns Trimmed subcategory tags, minus the redundant category prefix
 */
function parseSubcategories(raw: string | null): string[] {
  if (raw == null) {
    return [];
  }

  const segments = raw
    .split("|")
    .map((seg) => seg.trim())
    .filter((seg) => seg.length > 0);

  const first = segments[0];

  if (first != null && CATEGORY_SUBCATEGORY_TOKENS.has(first.toLowerCase())) {
    return segments.slice(1);
  }

  return segments;
}

/**
 * Extract and normalize the format scheme segment from a dev_identifier.
 * Expects `device:<scheme>:...`; returns the lowercased `<scheme>` only when
 * the leading `device` segment is present, else null.
 *
 * @param devIdentifier - Raw dev_identifier, possibly null
 * @returns Lowercased scheme segment, or null
 */
function schemeSegment(devIdentifier: string | null): string | null {
  if (devIdentifier == null) {
    return null;
  }

  const segments = devIdentifier.toLowerCase().split(":");

  if (segments[0] !== "device") {
    return null;
  }

  const scheme = segments[1];

  return scheme != null && scheme.length > 0 ? scheme : null;
}

function hasColumn(db: DatabaseSync, table: string, column: string): boolean {
  const row = db
    .prepare("SELECT 1 FROM pragma_table_info(?) WHERE name = ? LIMIT 1")
    .get(table, column);

  return row != null;
}
