// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// Finding the browser item a device name refers to. The remote script matches names
// only within one browser section, and refuses a plug-in installed in more than
// one format as ambiguous, so the search across sections happens here.

import { assertDefined } from "#src/shared/error-message.ts";
import {
  type BrowserItem,
  type BrowserItemResolution,
} from "#src/tools/device/create/helpers/remote-script-contract.ts";
import { spacelessName } from "../../../live-library/query/plugins/same-plugin-name.ts";
import { pathSegment } from "../../../live-library/reconstruct-path.ts";
import {
  type RemoteScriptReply,
  remoteScriptRequest,
  replyError,
  unavailableReply,
} from "../remote-script-client.ts";
import {
  type Candidate,
  type ListedItem,
  SECTIONS,
  type Section,
  candidateList,
  ambiguity,
  listedItems,
  pooledCandidates,
  searchFailed,
} from "./browser-candidates.ts";
import { RemoteScriptTimeout } from "../remote-script-errors.ts";
import {
  pluginFolderFormat,
  pluginPathFormat,
} from "./plugin-folder-format.ts";
import { type PluginFormat } from "../../../live-library/library-types.ts";

/** Which format a name loads when a plug-in has several, best first. */
const FORMAT_ORDER: PluginFormat[] = ["VST3", "AU", "VST"];

/** The format folders as Live spells them, which need no listing to reach. */
const LIVE_FORMAT_FOLDERS = new Set(["VST3", "VST", "AUv2"]);

/** How many similar names a refusal suggests. */
const MAX_SUGGESTED = 5;

/** Browser names that are really filenames. */
const FILE_SUFFIX = /\.(?:amxd|adg|adv)$/;

/** Rack and preset files, which `preset` can load by absolute path. */
export const PRESET_FILE = /\.(?:adv|adg)$/i;

/**
 * Find the one browser item a device name refers to. `<section>/<path>`, e.g.
 * `Plug-Ins/VST3/FabFilter/Pro-Q 4`, names one directly. Anything else is
 * searched for in every section: exact names, else names that are the same
 * once spaces are ignored. A name that only appears inside another ("Diva" in
 * "PPal Diva") is refused, naming those as suggestions.
 * @param deviceName - The name the call used
 * @param endsAt - When the whole lookup must be done, in epoch ms
 * @returns The item, an error worded for the model, or `available: false`
 * @throws RemoteScriptTimeout when `endsAt` passes before the search is done
 */
export async function lookUpBrowserDevice(
  deviceName: string,
  endsAt: number,
): Promise<BrowserItemResolution> {
  const wanted = deviceName.trim();
  const prefixed = sectionPrefixed(wanted);

  if (prefixed == null) {
    return await searchSections(deviceName, wanted, endsAt);
  }

  const rest = await withFormatFolder(deviceName, prefixed, endsAt);

  if (typeof rest !== "string") {
    return rest;
  }

  const resolution = await findAtPath(
    deviceName,
    { section: prefixed.section, rest },
    {
      missing: () => nothingNamed(deviceName),
      shared: (items) => sharedDevicePath(deviceName, items),
    },
    endsAt,
  );

  return prefixed.section.type === "plugin" && "notFound" in resolution
    ? await pluginElsewhere(
        deviceName,
        prefixed.section,
        rest,
        resolution,
        endsAt,
      )
    : resolution;
}

/**
 * One /list request that must finish by a shared deadline: Live skips it if it
 * hasn't started it by then. A skipped or unfinished one throws, so a search
 * never reads a half-listed section as a complete one.
 * @param query - The /list params
 * @param endsAt - When the lookup must be done, in epoch ms
 * @returns The reply
 * @throws RemoteScriptTimeout when the deadline passes first
 */
export async function listBrowser(
  query: Record<string, string>,
  endsAt: number,
): Promise<RemoteScriptReply> {
  const reply = await remoteScriptRequest({
    route: "/list",
    query,
    expiresInMs: endsAt - Date.now(),
  });

  if (reply.available && reply.status === 504) {
    throw new RemoteScriptTimeout(replyError(reply), true);
  }

  return reply;
}

/**
 * Split off a leading section label, e.g. `Plug-Ins/VST3/FabFilter/Pro-Q 4`.
 * @param wanted - The name the call used, trimmed
 * @returns The section and the path under it, or null when there's no label
 */
export function sectionPrefixed(
  wanted: string,
): { section: Section; rest: string } | null {
  const section = SECTIONS.find((candidate) =>
    wanted.toLowerCase().startsWith(`${candidate.label.toLowerCase()}/`),
  );

  return section == null
    ? null
    : { section, rest: wanted.slice(section.label.length + 1) };
}

/**
 * The folders and name of a path below its section, as the lookup reads them.
 * @param rest - Everything after the section
 * @returns The trimmed, non-empty segments
 */
export function pathSegments(rest: string): string[] {
  return rest
    .split("/")
    .map((segment) => segment.trim())
    .filter((segment) => segment !== "");
}

/**
 * Find the item a section-prefixed name spells out, one level listing its folder.
 * @param name - The name the call used
 * @param prefixed - Its section, and everything after the section
 * @param prefixed.section - The section it starts with
 * @param prefixed.rest - Everything after the section
 * @param refusals - What to say when the path can't be settled
 * @param refusals.missing - The resolution when nothing is there
 * @param refusals.shared - The error when several loadable items are there,
 *   given them. Live can list two files at one browser path, and the
 *   remote script loads the first, so one is never picked.
 * @param endsAt - When the lookup must be done, in epoch ms
 * @returns The resolution
 */
export async function findAtPath(
  name: string,
  { section, rest }: { section: Section; rest: string },
  {
    missing,
    shared,
  }: {
    missing: () => BrowserItemResolution;
    shared: (items: ListedItem[]) => string;
  },
  endsAt: number,
): Promise<BrowserItemResolution> {
  const segments = pathSegments(rest);
  const leaf = segments.pop();

  if (leaf == null) {
    return missing();
  }

  const reply = await listBrowser(
    {
      type: section.type,
      recursive: "false",
      ...(segments.length > 0 ? { path: segments.join("/") } : {}),
    },
    endsAt,
  );

  if (!reply.available) {
    return unavailableReply(reply);
  }

  // A folder that isn't there is a 404, which means the same as no such item.
  if (reply.status !== 200 && reply.status !== 404) {
    return searchFailed(name, reply);
  }

  const key = normalizedName(leaf);
  const named =
    reply.status === 200
      ? listedItems(reply).filter(
          (child) =>
            child.loadable !== false && normalizedName(child.name) === key,
        )
      : [];
  // `Foo.adv` names one of `Foo.adg` and `Foo.adv`; a bare `Foo` names neither.
  const spelled = named.filter(
    (child) => spelledName(child.name) === spelledName(leaf),
  );
  const items = spelled.length > 0 ? spelled : named;

  if (items.length > 1) {
    return { available: true, error: shared(items) };
  }

  return items[0] == null ? missing() : found({ ...items[0], section });
}

/**
 * A plug-in path's format folder, as Live spells it. The format matches by
 * kind, so `AU` and `au` both reach Live's `AUv2` folder. Live's own
 * spellings need no listing.
 * @param name - The name the call used
 * @param prefixed - The section and the path under it
 * @param prefixed.section - The section the path starts with
 * @param prefixed.rest - Everything after the section
 * @param endsAt - When the lookup must be done, in epoch ms
 * @returns The path under the section with the real folder, or the failure
 */
async function withFormatFolder(
  name: string,
  { section, rest }: { section: Section; rest: string },
  endsAt: number,
): Promise<string | BrowserItemResolution> {
  const [folder, ...more] = pathSegments(rest);
  const format = pluginPathFormat(folder);

  if (
    section.type !== "plugin" ||
    folder == null ||
    more.length === 0 ||
    format == null ||
    LIVE_FORMAT_FOLDERS.has(folder)
  ) {
    return rest;
  }

  const reply = await listBrowser(
    { type: section.type, recursive: "false" },
    endsAt,
  );

  if (!reply.available) {
    return unavailableReply(reply);
  }

  // The top folders always exist, so a 404 here is as odd as any other failure.
  if (reply.status !== 200) {
    return searchFailed(name, reply);
  }

  const real = listedItems(reply).find(
    (item) => pluginFolderFormat(item.name) === format,
  );

  return [real?.name ?? folder, ...more].join("/");
}

/**
 * Say where a plug-in is when its path was wrong (the vendor folder, usually).
 * @param name - The name the call used
 * @param section - The Plug-Ins section
 * @param rest - The path under it, format folder as Live's
 * @param missing - The plain not-found, kept when the search can't help
 * @param endsAt - When the lookup must be done, in epoch ms
 * @returns A not-found naming the plug-in's paths, in the asked format when
 *   it has that one, else `missing`
 */
async function pluginElsewhere(
  name: string,
  section: Section,
  rest: string,
  missing: BrowserItemResolution,
  endsAt: number,
): Promise<BrowserItemResolution> {
  const segments = pathSegments(rest);
  const key = normalizedName(segments.at(-1) ?? "");
  let reply: RemoteScriptReply;

  // Only a hint: a search that fails or runs out of time leaves the not-found.
  try {
    reply = await listBrowser({ type: section.type, q: key }, endsAt);
  } catch {
    return missing;
  }

  if (!reply.available || reply.status !== 200) {
    return missing;
  }

  const named = listedItems(reply)
    .filter((item) => normalizedName(item.name) === key)
    .map((item) => ({ ...item, section }));
  // The typed folder may be a vendor ("Audio Damage"), not a format.
  const format = pluginPathFormat(segments[0]);
  const inFormat =
    format == null
      ? []
      : named.filter(
          (item) => pluginFolderFormat(item.path.split("/")[0]) === format,
        );
  const elsewhere = inFormat.length > 0 ? inFormat : named;

  return elsewhere.length === 0
    ? missing
    : {
        available: true,
        error: `invalid device "${name}": no plug-in is at that path; Live lists it at ${candidateList(elsewhere)}`,
        notFound: true,
      };
}

/**
 * The refusal for a device path that two items share. Only a rack or preset
 * file has a way forward: `preset` takes a file's absolute path.
 * @param deviceName - The name the call used
 * @param items - The items at that path
 * @returns The error
 */
function sharedDevicePath(deviceName: string, items: ListedItem[]): string {
  const files = items.every((item) => PRESET_FILE.test(item.name));
  const next = files
    ? "; to load one, pass its absolute path from ppal-library as preset, without deviceName"
    : "";

  return `deviceName "${deviceName}" matches ${items.length} items at that browser path, so none was loaded${next}`;
}

/**
 * A name compared the way the remote script compares it: trimmed, any case,
 * accents composed, in path form, and without a filename suffix.
 * @param name - A browser name or the name the call used
 * @returns The comparable name
 */
export function normalizedName(name: string): string {
  return spelledName(name).replace(FILE_SUFFIX, "");
}

/**
 * A name as spelled, suffix kept, in the form names are compared in.
 * @param name - A name
 * @returns It trimmed, NFC, in path form and lowercase
 */
function spelledName(name: string): string {
  return pathSegment(name.trim().normalize("NFC")).toLowerCase();
}

/**
 * The resolution for a match.
 * @param match - The matched item
 * @returns The item, as the load route takes it
 */
export function found(match: Candidate): BrowserItemResolution {
  return { available: true, item: browserItem(match) };
}

// --- Helpers below main export ---

/**
 * Search every section for a name.
 * @param deviceName - The name the call used
 * @param wanted - The name, trimmed
 * @param endsAt - When the search must be done, in epoch ms
 * @returns The resolution
 */
async function searchSections(
  deviceName: string,
  wanted: string,
  endsAt: number,
): Promise<BrowserItemResolution> {
  const key = normalizedName(wanted);

  if (key === "") {
    return nothingNamed(deviceName);
  }

  const candidates = pooledCandidates(
    deviceName,
    await Promise.all(
      SECTIONS.map(async (section) => ({
        section,
        reply: await listBrowser({ type: section.type, q: key }, endsAt),
      })),
    ),
  );

  if (!Array.isArray(candidates)) {
    return candidates;
  }

  const spelled = candidates.filter(
    (item) => normalizedName(item.name) === key,
  );
  // The whole listing finds names that match without spaces and feeds the
  // suggestions; a spelled name needs neither.
  const listed = spelled.length > 0 ? [] : await listedWhole(key, endsAt);
  const spaceless = spacelessName(key);
  const matches =
    spelled.length > 0
      ? spelled
      : listed.filter(
          (item) => spacelessName(normalizedName(item.name)) === spaceless,
        );
  const chosen = matches.length === 1 ? matches[0] : preferredFormat(matches);

  if (chosen != null) {
    return found(chosen);
  }

  return matches.length === 0
    ? nothingNamed(
        deviceName,
        // A failed listing leaves the first search's items to suggest.
        similarNames(listed.length > 0 ? listed : candidates, spaceless),
      )
    : {
        available: true,
        error: ambiguity(
          { name: "deviceName", noun: "devices" },
          deviceName,
          matches,
        ),
        // So a preset can still settle which device the name means.
        candidates: matches.map(browserItem),
      };
}

/**
 * Every device in every section. It finds the names that match once spaces are
 * ignored ("Valhalla Supermassive" for "ValhallaSupermassive"), which the
 * remote script's search can't, and feeds the suggestions when nothing matches.
 * @param key - The name, normalized, for an error that is dropped on failure
 * @param endsAt - When the lookup must be done, in epoch ms
 * @returns The devices, or none when a listing fails
 * @throws RemoteScriptTimeout when `endsAt` passes first, as the search does
 */
async function listedWhole(key: string, endsAt: number): Promise<Candidate[]> {
  let candidates: Candidate[] | BrowserItemResolution;

  // Only a second chance: a listing that fails leaves the first search's
  // matches and suggestions. Running out of time doesn't, or a device that is
  // there would read as missing.
  try {
    candidates = pooledCandidates(
      key,
      await Promise.all(
        SECTIONS.map(async (section) => ({
          section,
          // Plug-ins without their presets, which only a spelled name loads.
          reply: await listBrowser(
            {
              type: section.type,
              ...(section.type === "plugin" && { plugins_only: "true" }),
            },
            endsAt,
          ),
        })),
      ),
    );
  } catch (error) {
    if (error instanceof RemoteScriptTimeout) {
      throw error;
    }

    return [];
  }

  return Array.isArray(candidates) ? candidates : [];
}

/**
 * The match to load when the matches are one plug-in name in different formats:
 * the one in the best format, VST3 then AU then VST, whoever made the others.
 * Two in the best format are ambiguous, as when hosted.
 * @param matches - The matches, more than one
 * @returns That match, or null when the matches are different things or the
 *   best format has more than one
 */
function preferredFormat(matches: Candidate[]): Candidate | null {
  const names = new Set(matches.map((match) => normalizedName(match.name)));
  // Anything but a plug-in in a format we rank drops out, shortening the list.
  const ranked = matches.flatMap((match) => {
    const rank =
      match.section.type === "plugin" ? formatRank(match.path) : null;

    return rank == null ? [] : [{ match, rank }];
  });

  if (names.size !== 1 || ranked.length !== matches.length) {
    return null;
  }

  const bestRank = Math.min(...ranked.map(({ rank }) => rank));
  const best = ranked.filter(({ rank }) => rank === bestRank);

  return best.length === 1
    ? assertDefined(best[0], "best-ranked format").match
    : null;
}

/**
 * How much a plug-in's format is preferred, lower first, read off the top
 * folder of its path.
 * @param path - The plug-in's path under Plug-Ins
 * @returns The rank, or null for a folder that isn't a format
 */
function formatRank(path: string): number | null {
  const format = pluginFolderFormat(path.split("/")[0]);

  return format == null ? null : FORMAT_ORDER.indexOf(format);
}

/**
 * The items whose name contains the wanted one, spaces ignored, shortest first.
 * They are suggestions: none is loaded for the name.
 * @param candidates - Every device listed
 * @param wanted - The name, normalized and without spaces
 * @returns At most MAX_SUGGESTED of them
 */
function similarNames(candidates: Candidate[], wanted: string): Candidate[] {
  const closest = candidates
    .filter((item) => spacelessName(normalizedName(item.name)).includes(wanted))
    .toSorted(
      (a, b) =>
        a.name.length - b.name.length ||
        (formatRank(a.path) ?? FORMAT_ORDER.length) -
          (formatRank(b.path) ?? FORMAT_ORDER.length),
    );
  const named = new Map<string, Candidate>();

  // The same plug-in in several formats takes one place, in its best format.
  for (const item of closest) {
    const id = `${item.section.type}/${normalizedName(item.name)}`;

    if (!named.has(id)) {
      named.set(id, item);
    }
  }

  return [...named.values()].slice(0, MAX_SUGGESTED);
}

/**
 * The resolution for a name nothing has.
 * @param deviceName - The name the call used
 * @param similar - Items whose names contain it, to suggest
 * @returns The error
 */
function nothingNamed(
  deviceName: string,
  similar: Candidate[] = [],
): BrowserItemResolution {
  const suggestion =
    similar.length > 0
      ? `. Similar names, none loaded; pass one as deviceName: ${candidateList(similar)}`
      : "";

  return {
    available: true,
    error: `invalid device "${deviceName}": no native device, plug-in, or Max for Live device has that name${suggestion}`,
    notFound: true,
  };
}

/**
 * @param match - A matched item
 * @returns It as the load route takes it
 */
function browserItem(match: Candidate): BrowserItem {
  const [folder, maker, ...rest] = match.path.split("/");
  const isPlugin = match.section.type === "plugin";
  const format = isPlugin ? pluginFolderFormat(folder) : null;
  // The folder after the format. A VST2 sits in none: its name comes next.
  const vendor = isPlugin && rest.length > 0 ? maker : undefined;

  return {
    type: match.section.type,
    path: match.path,
    name: match.name,
    ...(format != null && { format }),
    ...(vendor != null && vendor !== "" && { vendor }),
  };
}
