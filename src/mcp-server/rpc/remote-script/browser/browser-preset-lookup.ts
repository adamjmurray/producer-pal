// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

// Finding the preset a `preset` arg refers to. Live's browser files every
// device preset (.adv, and .adg racks built around a device) under that device,
// so a name is searched there first. Live's library database reaches presets
// filed elsewhere, such as a pack's drum kits: a name the browser lacks is
// looked up there, and one it finds once is refused if the database has
// several. A name it finds several times is settled by the database's files, as
// the browser lists one file under every device a rack is built around. A file
// path from ppal-library names one directly.

import { isAbsolutePath } from "#src/tools/shared/remote-script/absolute-path.ts";
import {
  normalizedName,
  pathSegments,
  SECTIONS,
  type Section,
  sectionPrefixed,
} from "#src/tools/device/create/helpers/browser-item-name.ts";
import {
  type BrowserItemResolution,
  type PresetScope,
} from "#src/tools/device/create/helpers/remote-script-contract.ts";
import {
  type Candidate,
  candidateList,
  pooledCandidates,
} from "./browser-candidates.ts";
import { findAtPath, found, listBrowser } from "./browser-device-lookup.ts";
import {
  drumKitFilesAt,
  duplicatePresetFiles,
  listedPresetFiles,
  loadablePresetFile,
  lookUpPresetFile,
  presetFile,
  severalPresets,
} from "./browser-preset-files.ts";
import { presetFileIsFor } from "./preset-file-device.ts";

/** Sections that hold presets. Plug-ins list none. */
const PRESET_SECTIONS = SECTIONS.filter((section) => section.type !== "plugin");

/**
 * Find the one preset a `preset` arg refers to: a file path, a
 * `<section>/<path>` browser path, or a name searched for among the presets.
 * A name must match exactly (any case, with or without its suffix): loading a
 * preset that merely contains it would load one the caller didn't name. A name
 * the browser doesn't have is looked up in Live's library database. One it
 * finds once is refused when the database has other files by that name. Ones it
 * finds several times are refused with the database's files, or load when the
 * database has just the one and the browser's matches are that one file. A
 * browser path is checked against a named device before its folder is listed.
 * @param preset - The preset as the call named it
 * @param scope - The device whose presets a name is searched among, if the call
 *   named one
 * @param endsAt - When the whole lookup must be done, in epoch ms
 * @returns The item, an error worded for the model, or `available: false`
 * @throws RemoteScriptTimeout when `endsAt` passes before the search is done
 */
export async function lookUpBrowserPreset(
  preset: string,
  scope: PresetScope | undefined,
  endsAt: number,
): Promise<BrowserItemResolution> {
  const wanted = preset.trim();

  if (isAbsolutePath(wanted)) {
    // A device in the Set may take any preset, a rack included.
    return scope != null &&
      !scope.orAnywhere &&
      "item" in presetFile(wanted) &&
      !(await presetFileIsFor(wanted, scope.device))
      ? notAPresetFor(preset, scope)
      : await loadablePresetFile(wanted);
  }

  const prefixed = sectionPrefixed(wanted);

  if (prefixed != null) {
    return await lookUpAtPath(preset, prefixed, scope, endsAt);
  }

  const key = normalizedName(wanted);

  if (key === "") {
    return nothingNamed(preset, scope);
  }

  const searched = await searchByName(preset, key, scope, endsAt);

  if ("available" in searched) {
    return searched;
  }

  if (searched.exact.length > 0) {
    // Live's browser doesn't list every file, and lists a rack under each
    // device it is built around, so its matches say little about the files.
    const fromLibrary =
      searched.exact.length === 1
        ? await duplicatePresetFiles(
            preset,
            key,
            searched.searchedScope,
            endsAt,
          )
        : await listedPresetFiles(
            preset,
            key,
            searched.exact,
            searched.searchedScope,
            endsAt,
          );

    return fromLibrary ?? pickPreset(preset, searched.exact);
  }

  return (
    (await lookUpPresetFile(preset, key, scope, endsAt)) ??
    nothingNamed(preset, searched.searchedScope, searched.close)
  );
}

// --- Helpers below main export ---

/**
 * Find the preset a `<section>/<path>` spells. When the call named a device,
 * the path is checked against it before the folder is listed, so a path for
 * another device is refused for that, not for being shared. A Drum Rack also
 * takes a kit the browser files under Instrument Rack, judged by its file.
 * @param preset - The preset as the call named it
 * @param prefixed - Its section, and everything after the section
 * @param prefixed.section - The section it starts with
 * @param prefixed.rest - Everything after the section
 * @param scope - The device the call named, if any
 * @param endsAt - When the lookup must be done, in epoch ms
 * @returns The resolution
 */
async function lookUpAtPath(
  preset: string,
  prefixed: { section: Section; rest: string },
  scope: PresetScope | undefined,
  endsAt: number,
): Promise<BrowserItemResolution> {
  const { section, rest } = prefixed;
  const segments = pathSegments(rest);

  if (
    scope != null &&
    !scope.orAnywhere &&
    segments.length > 0 &&
    !inScope({ type: section.type, path: segments.join("/") }, scope)
  ) {
    const kits = await drumKitFilesAt(section.type, segments, scope, endsAt);

    if (kits.length > 1) {
      return { available: true, error: sharedAtPath(preset, kits.length) };
    }

    return kits[0] == null
      ? notAPresetFor(preset, scope)
      : await loadablePresetFile(kits[0].path);
  }

  return await findAtPath(
    preset,
    prefixed,
    {
      missing: () => nothingNamed(preset, scope),
      shared: (items) => sharedAtPath(preset, items.length),
    },
    endsAt,
  );
}

/**
 * @param preset - The preset as the call named it
 * @param count - How many items sit at its browser path
 * @returns The refusal for a path that does not name one
 */
function sharedAtPath(preset: string, count: number): string {
  return `preset "${preset}" matches ${count} items at that browser path; pass a file's absolute path from ppal-library as preset`;
}

/** What a name search in the browser found. */
interface NameSearch {
  /** The presets named exactly that */
  exact: Candidate[];
  /** Every preset whose name contains it */
  close: Candidate[];
  /** The device the browser pass ended on, if any: the one errors name */
  searchedScope: PresetScope | undefined;
}

/**
 * Search the browser for a preset name: under its device, then, for a device
 * already in the Set, anywhere.
 * @param preset - The preset as the call named it
 * @param key - The name, normalized
 * @param scope - The device whose presets it's searched among, if any
 * @param endsAt - When the search must be done, in epoch ms
 * @returns What it found, or a failed search
 */
async function searchByName(
  preset: string,
  key: string,
  scope: PresetScope | undefined,
  endsAt: number,
): Promise<NameSearch | BrowserItemResolution> {
  const exactOf = (candidates: Candidate[]): Candidate[] =>
    candidates.filter((item) => normalizedName(item.name) === key);
  const scoped = await searchPresets(preset, key, scope, endsAt);

  if (!Array.isArray(scoped)) {
    return scoped;
  }

  if (scope?.orAnywhere !== true || exactOf(scoped).length > 0) {
    return { exact: exactOf(scoped), close: scoped, searchedScope: scope };
  }

  const anywhere = await searchPresets(preset, key, undefined, endsAt);

  return Array.isArray(anywhere)
    ? {
        exact: exactOf(anywhere),
        close: anywhere,
        searchedScope: undefined,
      }
    : anywhere;
}

/**
 * Search for a preset name, under one device or in every section.
 * @param preset - The preset as the call named it
 * @param key - The name, normalized
 * @param scope - The device to search under, if any
 * @param endsAt - When the search must be done, in epoch ms
 * @returns Every preset whose name contains it, or a failed search
 */
async function searchPresets(
  preset: string,
  key: string,
  scope: PresetScope | undefined,
  endsAt: number,
): Promise<Candidate[] | BrowserItemResolution> {
  const searches: Array<{ section: Section; path?: string }> =
    scope == null
      ? PRESET_SECTIONS.map((section) => ({ section }))
      : scopeSection(scope);
  const searched = await Promise.all(
    searches.map(async ({ section, path }) => ({
      section,
      reply: await listBrowser(
        {
          type: section.type,
          presets: "true",
          q: key,
          ...(path == null ? {} : { path }),
        },
        endsAt,
      ),
    })),
  );

  // A device with no preset folder is a 404: it has no presets.
  return pooledCandidates(preset, searched, scope != null);
}

/**
 * The one match, or an error naming them all.
 * @param preset - The preset as the call named it
 * @param exact - The presets with exactly that name, at least one
 * @returns The resolution
 */
function pickPreset(preset: string, exact: Candidate[]): BrowserItemResolution {
  return exact.length === 1
    ? found(exact[0] as Candidate)
    : severalPresets(preset, exact);
}

/**
 * The section a device's presets are under.
 * @param scope - The device
 * @returns The one search to run, or none when the section is unknown
 */
function scopeSection(
  scope: PresetScope,
): Array<{ section: Section; path: string }> {
  const section = PRESET_SECTIONS.find(({ type }) => type === scope.type);

  return section == null ? [] : [{ section, path: scope.path }];
}

/**
 * Whether a browser path sits under the device a call named.
 * @param item - The path, as a section type and a path below the section
 * @param item.type - The section's remote script type
 * @param item.path - The path, trimmed
 * @param scope - The device
 * @returns True when the path is one of that device's presets
 */
function inScope(
  item: { type: string; path: string },
  scope: PresetScope,
): boolean {
  return (
    item.type === scope.type &&
    folded(item.path).startsWith(`${folded(scope.path)}/`)
  );
}

/**
 * @param path - A browser path
 * @returns The path composed and in lower case, as the browser compares it
 */
function folded(path: string): string {
  return path.normalize("NFC").toLowerCase();
}

/**
 * The resolution for a preset that belongs to another device.
 * @param preset - The preset as the call named it
 * @param scope - The device the call named
 * @returns The error
 */
function notAPresetFor(
  preset: string,
  scope: PresetScope,
): BrowserItemResolution {
  return {
    available: true,
    error: `preset "${preset}" is not a preset for ${scope.device}`,
  };
}

/**
 * The resolution for a preset name nothing has.
 * @param preset - The preset as the call named it
 * @param scope - The device searched under, if any
 * @param close - Presets whose names contain it, to offer instead
 * @returns The error
 */
function nothingNamed(
  preset: string,
  scope: PresetScope | undefined,
  close: Candidate[] = [],
): BrowserItemResolution {
  const where = scope == null ? "" : ` for ${scope.device}`;
  const offer =
    close.length === 0
      ? "Search ppal-library (kind: preset or device-group) and pass a result's path as preset"
      : `Close matches, to pass as preset: ${candidateList(close)}`;

  return {
    available: true,
    error: `no preset "${preset}"${where}. ${offer}`,
  };
}
