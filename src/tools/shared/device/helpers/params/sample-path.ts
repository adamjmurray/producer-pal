// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// Text checks on sample paths. V8 has no filesystem, so nothing here knows
// whether a file exists.

const DRIVE_PATH = /^[a-z]:[\\/](.*)$/is;
const SHARE_PATH = /^\\\\[^\\/]+(.*)$/s;

const WINDOWS_SEPARATORS = /[\\/]+/;

/** A drive or a share with no file after it. */
const BARE_ROOT = /^(?:[a-z]:|\\\\[^\\]+(?:\\[^\\]+)?)$/i;

/**
 * Why a Windows path can't name a sample file, whatever is on the disk. Live
 * drops the sample a Simpler holds when handed one that climbs above its root.
 * A macOS path is never refused: Live loads "/../Users/x/kick.aif", and keeps
 * the old sample when handed a folder.
 * @param path - The absolute path the call asked for
 * @returns The reason, or null when the path may name a file
 */
export function samplePathRefusal(path: string): string | null {
  const share = SHARE_PATH.exec(path)?.[1];
  const rest = share ?? DRIVE_PATH.exec(path)?.[1];

  if (rest == null) {
    return null;
  }

  const segments = rest.split(WINDOWS_SEPARATORS);
  const rootFolders = share == null ? 0 : 1; // the share's own name
  const folders = resolveFolders(segments, rootFolders);

  if (folders == null) {
    return `'sample' path climbs above its root (got "${path}")`;
  }

  return folders.length <= rootFolders || /^\.\.?$/.test(segments.at(-1) ?? "")
    ? `'sample' must name a file, not a folder (got "${path}")`
    : null;
}

/**
 * Whether a path read back from Live can be a loaded sample. After a path it
 * can't load, Live may report a bare root (`C:/`) though the Simpler is empty.
 * @param path - The path Live reports
 * @returns False for an empty path, a bare root, or a trailing separator
 */
export function isSampleFilePath(path: string): boolean {
  return path !== "" && !/[\\/]$/.test(path) && !BARE_ROOT.test(path);
}

/**
 * Whether Live's read-back is the path the call asked for.
 * @param readBack - The path Live reports
 * @param requested - The path the call asked for
 * @returns True when both name the same file
 */
export function isSameSamplePath(readBack: string, requested: string): boolean {
  return readBack === requested || readBack === reportedPath(requested);
}

// --- Helpers below main exports ---

/**
 * A path as `file_path` reads it back after Live loads the file. Live resolves
 * "." and ".." in a Windows path, and keeps the case it was sent. A drive path
 * comes back with forward slashes, a share as `\\server\share\…`.
 * @param path - The path the call asked for
 * @returns The path `file_path` reads back
 */
function reportedPath(path: string): string {
  const [, drive, server, rest] =
    /^(?:([a-z]:)|[\\/]{2}([^\\/]+))[\\/](.*[^\\/])$/i.exec(path) ?? [];

  if (rest == null) {
    return path;
  }

  const folders = resolveFolders(
    rest.split(WINDOWS_SEPARATORS),
    drive == null ? 1 : 0,
  );

  if (folders == null) {
    return path;
  }

  return drive == null
    ? [`\\\\${server}`, ...folders].join("\\")
    : [drive, ...folders].join("/");
}

/**
 * Resolve "." and ".." in a path's segments.
 * @param segments - The segments after the drive, server or leading slash
 * @param rootFolders - How many leading folders ".." can't leave
 * @returns The folders left, or null when the path climbs above its root
 */
function resolveFolders(
  segments: string[],
  rootFolders: number,
): string[] | null {
  const folders: string[] = [];

  for (const segment of segments) {
    if (segment === "..") {
      if (folders.length <= rootFolders) {
        return null;
      }

      folders.pop();
    } else if (segment !== "" && segment !== ".") {
      folders.push(segment);
    }
  }

  return folders;
}
