// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { type PathLike } from "#src/shared/live-api-path-builders.ts";

/** What `id` reads when the object points at nothing. */
export const NONEXISTENT_ID = "0";

/**
 * Parse an ID or path value to a path string for LiveAPI constructor
 * @param idOrPath - ID number/string, path string, PathLike object, or ["id", "123"] array
 * @returns Path string for LiveAPI constructor
 * @throws Error if array format is invalid
 */
export function parseIdOrPath(
  idOrPath: string | number | readonly (string | number)[] | PathLike,
): string {
  // Handle PathLike objects (with toString method, not string/number/array)
  if (typeof idOrPath === "object" && !Array.isArray(idOrPath)) {
    return String(idOrPath);
  }

  // Handle array format ["id", "123"] from Live API calls
  if (Array.isArray(idOrPath)) {
    if (idOrPath.length === 2 && idOrPath[0] === "id") {
      return `id ${String(idOrPath[1])}`;
    }

    throw new Error(
      `Invalid array format for LiveAPI.from(): expected ["id", value], got [${String(idOrPath)}]`,
    );
  }

  if (typeof idOrPath === "number") {
    return `id ${idOrPath}`;
  }

  if (/^\d+$/.test(idOrPath)) {
    return `id ${idOrPath}`;
  }

  return idOrPath;
}

/** The path root that names the device an object was built for. */
export const HOST_DEVICE = "this_device";

/**
 * Split a path rooted at this_device into what follows it. Surrounding
 * whitespace is ignored, so " this_device" and "this_device " are this_device.
 *
 * @param target - A path or "id N" string
 * @returns "" for this_device itself, the rest for `this_device <rest>`, and
 *   null for any other target
 */
export function parseHostDevicePath(target: string): string | null {
  const trimmed = target.trim();

  if (trimmed === HOST_DEVICE) {
    return "";
  }

  if (
    !trimmed.startsWith(HOST_DEVICE) ||
    !/\s/.test(trimmed[HOST_DEVICE.length] as string)
  ) {
    return null;
  }

  return trimmed.slice(HOST_DEVICE.length).trimStart();
}
