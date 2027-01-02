// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

/**
 * Find preset files (.adv, .adg) by name in Live's browser DB. For presets
 * Live's device browser doesn't list, like a pack's drum kits.
 *
 * Read-only: SELECT statements only.
 */

import { type DatabaseSync } from "node:sqlite";
import { deviceTypeForKind, fourCCsForKind } from "../library-filters.ts";
import { type LibraryDeviceKind } from "../library-types.ts";
import { nameFromPathSegment } from "#src/tools/device/create/helpers/browser-item-name.ts";
import { resolveAbsolutePaths } from "../reconstruct-path.ts";
import { isDrumRackScope } from "./drum-rack-scope.ts";
import { withLiveDb } from "./live-db-query.ts";
import { IN_A_PLACE, IN_LIBRARY_VIEWS } from "./candidate-query.ts";

export interface PresetFile {
  /** The file name, with its suffix */
  name: string;
  /** Absolute path, with forward slashes */
  path: string;
}

export interface PresetFileQuery {
  /** The preset name, lowercase, with no suffix, in path form */
  name: string;
  /** Only presets for this device */
  device?: { name: string; kind: LibraryDeviceKind };
}

/** Racks have no folder of their own to learn their class from. */
const RACK_CLASSES = new Map([
  ["drum rack", "device:ableton:instr:DrumGroupDevice"],
  ["instrument rack", "device:ableton:instr:InstrumentGroupDevice"],
  ["audio effect rack", "device:ableton:audiofx:AudioEffectGroupDevice"],
  ["midi effect rack", "device:ableton:midifx:MidiEffectGroupDevice"],
]);

/** Where a Drum Rack's presets are also filed (see `isDrumRackScope`). */
const INSTRUMENT_RACK_CLASS = RACK_CLASSES.get("instrument rack") as string;

const PRESET_TYPES = [
  ...fourCCsForKind("preset"),
  ...fourCCsForKind("device-group"),
];

/** The characters a LIKE pattern reads as more than themselves. */
const LIKE_SPECIAL = "%_\\";
const NAME_LIKE = String.raw`f.name LIKE ? ESCAPE '\'`;

/**
 * Presets with exactly this name (any case, with or without the suffix) among
 * the files Live lists in its browser. For a Drum Rack, that includes every
 * Instrument Rack of the name, not only those holding a Drum Rack.
 *
 * @param query - The name, and the device the presets must be for
 * @returns The files, or null when Live's database is missing or can't be read
 */
export async function findPresetFiles(
  query: PresetFileQuery,
): Promise<PresetFile[] | null> {
  return await withLiveDb<PresetFile[] | null>({
    onMissing: () => null,
    onError: () => null,
    run: (db) => presetFilesIn(db, query),
  });
}

// --- Helpers below main export ---

/**
 * @param db - Open database handle
 * @param query - The name, and the device
 * @returns The matching files with their paths
 */
function presetFilesIn(db: DatabaseSync, query: PresetFileQuery): PresetFile[] {
  const stored = nameFromPathSegment(query.name);
  const wanted = [stored, `${stored}.adv`, `${stored}.adg`];
  // SQLite folds the case of ASCII letters only, so the query matches any
  // character where the name has a non-ASCII one and the rows are checked below.
  const patterns = [
    ...new Set(
      wanted.flatMap((name) => [
        likePattern(name.normalize("NFC")),
        likePattern(name.normalize("NFD")),
      ]),
    ),
  ];
  const where = [
    `f.file_type IN (${PRESET_TYPES.map(() => "?").join(",")})`,
    `(${patterns.map(() => NAME_LIKE).join(" OR ")})`,
    IN_A_PLACE,
    IN_LIBRARY_VIEWS,
  ];
  const params: Array<string | number> = [...PRESET_TYPES, ...patterns];
  const wantedNames = new Set(wanted.map(foldName));

  if (query.device != null) {
    const deviceClass = classOf(db, query.device);

    // Without the device's class there's no telling which presets are its.
    if (deviceClass == null) {
      return [];
    }

    const classes = isDrumRackScope(query.device.name)
      ? [deviceClass, INSTRUMENT_RACK_CLASS]
      : [deviceClass];

    where.push(`f.device_id IN (${classes.map(() => "?").join(",")})`);
    params.push(...classes);
  }

  const rows = db
    .prepare(
      `SELECT f.file_id, f.name FROM files f WHERE ${where.join(" AND ")}`,
    )
    .all(...params) as unknown as Array<{ file_id: number; name: string }>;
  const paths = resolveAbsolutePaths(
    db,
    rows.map((row) => row.file_id),
  );

  const files = rows.flatMap(({ file_id, name }) => {
    const resolved = paths.get(file_id);

    return resolved == null ||
      resolved.truncated ||
      !wantedNames.has(foldName(name))
      ? []
      : [{ name, path: resolved.path }];
  });

  // The same file can be listed twice; the caller must see it once.
  return [...new Map(files.map((file) => [file.path, file])).values()].toSorted(
    (a, b) => a.path.localeCompare(b.path),
  );
}

/**
 * Live's class for a device, which presets record as their `device_id`. Taken
 * from the device's own entry (`Tape`, `Tape.amxd`, `Wavetable`), else guessed
 * from a folder named after it.
 *
 * @param db - Open database handle
 * @param device - The device's name, and its kind
 * @param device.name - The device as the browser names it
 * @param device.kind - Instrument, audio effect or MIDI effect
 * @returns The class, or null when nothing in the database identifies it
 */
function classOf(
  db: DatabaseSync,
  { name, kind }: { name: string; kind: LibraryDeviceKind },
): string | null {
  const rack = RACK_CLASSES.get(name.trim().toLowerCase());

  if (rack != null) {
    return rack;
  }

  return (
    ownClassOf(db, name.trim(), kind) ?? folderClassOf(db, name.trim(), kind)
  );
}

/**
 * @param name - A file name
 * @returns The name with case and Unicode form folded away
 */
function foldName(name: string): string {
  return name.normalize("NFC").toLowerCase();
}

/**
 * @param name - A file name
 * @returns A LIKE pattern for it (with `ESCAPE '\'`) that takes any character
 *   in place of a non-ASCII one
 */
function likePattern(name: string): string {
  let pattern = "";

  for (const char of name) {
    if (char > "\u007F") {
      pattern += "_";
    } else {
      pattern += LIKE_SPECIAL.includes(char) ? `\\${char}` : char;
    }
  }

  return pattern;
}

/**
 * The class of the device's own entry. Of several (a user copy of a Max
 * device), the one most presets point to.
 *
 * @param db - Open database handle
 * @param name - The device's name
 * @param kind - The device's kind
 * @returns The class, or null when no entry is named for the device
 */
function ownClassOf(
  db: DatabaseSync,
  name: string,
  kind: LibraryDeviceKind,
): string | null {
  const row = db
    .prepare(
      `SELECT o.device_id FROM files o
       WHERE o.name COLLATE NOCASE IN (?, ?)
         AND o.device_type = ?
         AND o.device_id IS NOT NULL AND o.device_id != ''
         AND o.device_id NOT LIKE '%GroupDevice'
       GROUP BY o.device_id
       ORDER BY (SELECT COUNT(*) FROM files p
                 WHERE p.device_id = o.device_id
                   AND p.file_type IN (${PRESET_TYPES.map(() => "?").join(",")})) DESC,
                o.device_id
       LIMIT 1`,
    )
    .get(name, `${name}.amxd`, deviceTypeForKind(kind), ...PRESET_TYPES) as
    | { device_id: string }
    | undefined;

  return row?.device_id ?? null;
}

/**
 * The class most of the presets in a folder named for the device share,
 * directly or one level down (Core Library files them under categories). Racks
 * don't count. An unrelated folder with the device's name can outvote the real
 * presets.
 *
 * @param db - Open database handle
 * @param name - The device's name
 * @param kind - The device's kind
 * @returns The class, or null when no such folder holds presets for such a device
 */
function folderClassOf(
  db: DatabaseSync,
  name: string,
  kind: LibraryDeviceKind,
): string | null {
  const folders = fourCCsForKind("folder");
  const named = `SELECT file_id FROM files
    WHERE name = ? COLLATE NOCASE
      AND file_type IN (${folders.map(() => "?").join(",")})`;
  const row = db
    .prepare(
      `SELECT device_id FROM files
       WHERE file_type IN (${PRESET_TYPES.map(() => "?").join(",")})
         AND device_type = ?
         AND device_id NOT LIKE '%GroupDevice'
         AND (parent_id IN (${named})
           OR parent_id IN (SELECT file_id FROM files WHERE parent_id IN (${named})))
       GROUP BY device_id ORDER BY COUNT(*) DESC LIMIT 1`,
    )
    .get(
      ...PRESET_TYPES,
      deviceTypeForKind(kind),
      name,
      ...folders,
      name,
      ...folders,
    ) as { device_id: string } | undefined;

  return row?.device_id ?? null;
}
