// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

/** A POSIX root, a Windows drive, or a Windows network share (`\\server`). */
const ABSOLUTE_PATH = /^(?:\/|[a-z]:[\\/]|\\\\)/i;

/**
 * Whether a path looks absolute, on any platform. A text check only: it never
 * touches the filesystem, so it works the same in V8 and Node.
 * @param path - The path to check
 * @returns True for `/…`, `C:\…` or `C:/…`, and `\\server\share\…`
 */
export function isAbsolutePath(path: string): boolean {
  return ABSOLUTE_PATH.test(path);
}
