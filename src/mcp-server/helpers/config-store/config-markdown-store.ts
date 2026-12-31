// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

// Generic read/write for a single machine-global markdown "slot" under
// ~/.producer-pal/ (e.g. context.md, system-prompt.md). These are authored by
// the user (hand-edited, or via the webui) and shared across every project and
// client. Filesystem access lives on the Node-for-Max side; the V8 tool code
// has no `fs`, so callers on that side must round-trip through a route.
//
// Each user-content feature (global context, custom system prompt) wraps these
// primitives with its own filename so the dir-resolution, atomic write, and
// Vitest-inert guard live in exactly one place.

import {
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import { dirname, join, relative, sep } from "node:path";
import { errorMessage } from "#src/shared/error-message.ts";
import { nodeWarn } from "../../node-for-max-logger.ts";
import { scratchConfigDir } from "./scratch-config-dir.ts";

// Detect Vitest so unit tests never read or clobber the developer's real
// ~/.producer-pal. A test opts back into real filesystem access by pointing
// PRODUCER_PAL_CONFIG_DIR at a temp dir. Mirrors file-logger.ts's guard.
const isRunningInVitest = process.env.VITEST === "true";

/**
 * Absolute path to the folder for user content (memory, context, skills): the
 * scratch folder while an eval has one on, else {@link homeConfigDir}.
 *
 * @returns Absolute path to the config directory
 */
export function configDir(): string {
  return scratchConfigDir() ?? homeConfigDir();
}

/**
 * The real config folder, scratch or not: machine settings stay here. Honors
 * the PRODUCER_PAL_CONFIG_DIR override (used by tests and advanced setups);
 * otherwise ~/.producer-pal.
 *
 * @returns Absolute path to the real config directory
 */
export function homeConfigDir(): string {
  return (
    process.env.PRODUCER_PAL_CONFIG_DIR ?? join(homedir(), ".producer-pal")
  );
}

/**
 * Absolute path to a named markdown slot inside the config directory.
 *
 * @param filename - Slot filename (e.g. "context.md")
 * @returns Absolute path to the file (or the override dir)
 */
export function resolveConfigPath(filename: string): string {
  return join(configDir(), filename);
}

/**
 * Read a config markdown slot verbatim. A missing file — the common,
 * empty-by-default case — yields an empty string so callers can treat "absent"
 * and "empty" identically. Any OTHER read error (permissions, I/O, a directory
 * in the file's place) throws instead of masking as empty: the slot may hold
 * real content we merely can't read right now, and returning "" would let the
 * editor's GET/PUT round-trip overwrite a recoverable file with nothing.
 *
 * Content is returned byte-faithful (not trimmed; only a leading BOM is
 * dropped) so a GET/PUT round-trip from the editor echoes exactly what was
 * written — otherwise a trailing newline would make the saved draft and the
 * server echo diverge and spuriously fire the editor's "changed externally"
 * banner. Callers that want a clean blob for display (e.g. the ppal-connect
 * injection) trim at the point of use.
 *
 * @param filename - Slot filename (e.g. "context.md")
 * @returns File contents verbatim, or "" when the file is absent
 */
export function readConfigMarkdown(filename: string): string {
  if (isConfigDirInert()) {
    return "";
  }

  try {
    return stripBom(readFileSync(resolveConfigPath(filename), "utf8"));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return "";
    }

    throw error;
  }
}

/**
 * Drop the byte order mark some Windows editors put at the start of a UTF-8
 * file. JSON.parse rejects it, and a model would see it as a stray character.
 *
 * @param text - A file's decoded contents
 * @returns The text without a leading BOM
 */
export function stripBom(text: string): string {
  return text.replace(/^\uFEFF/, "");
}

/**
 * Run one file's read inside a directory listing so a bad file can't take the
 * rest down. On any error (permissions, I/O) it warns and returns null; the
 * caller skips that file. Single-file readers and the editor's GET/PUT still
 * throw via {@link readConfigMarkdown}, so a file we can't read is never
 * mistaken for an empty one and overwritten.
 *
 * @param filename - Config-relative path being read (for the warning)
 * @param read - Performs the read
 * @returns The read result, or null when it threw
 */
export function skipIfUnreadable<T>(filename: string, read: () => T): T | null {
  try {
    return read();
  } catch (error) {
    nodeWarn(
      `Skipping unreadable ${resolveConfigPath(filename)}: ${errorMessage(error)}`,
    );

    return null;
  }
}

/**
 * Overwrite a config markdown slot with the given content, creating
 * ~/.producer-pal if needed. Writes to a temp file and renames it into place
 * so a crash mid-write can't leave a half-written file.
 *
 * @param filename - Slot filename (e.g. "context.md")
 * @param content - New markdown content
 */
export function writeConfigMarkdown(filename: string, content: string): void {
  if (isConfigDirInert()) {
    return;
  }

  writeConfigFileAtomic(resolveConfigPath(filename), content);
}

/**
 * Write a config file through a temp file and a rename, creating its directory
 * if needed, so a crash mid-write can't leave a half-written file. The one
 * place that write lives — settings.json goes through it too, not just the
 * markdown slots.
 *
 * Callers check {@link isConfigDirInert} first; this does not.
 *
 * @param target - Absolute path to write
 * @param content - The file's full contents
 */
export function writeConfigFileAtomic(target: string, content: string): void {
  const tmpPath = `${target}.tmp`;

  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(tmpPath, content, "utf8");
  renameSync(tmpPath, target);
}

/**
 * List the `.md` filenames directly inside a subdirectory of the config dir
 * (e.g. "memory"), sorted. A missing subdir — the empty-by-default case —
 * yields []. Only regular files count: non-`.md` entries AND any `.md`-named
 * directory are ignored (a `foo.md` directory would otherwise make a later read
 * throw EISDIR and wedge the whole collection). Nested directories are NOT
 * descended into (memory's basenames are slugs, so it must stay flat — skills,
 * which needs nesting, uses {@link listConfigMarkdownFilesRecursive}).
 *
 * @param subdir - Subdirectory under the config dir (e.g. "memory")
 * @returns Sorted list of `.md` basenames (e.g. ["a.md", "b.md"])
 */
export function listConfigMarkdownFiles(subdir: string): string[] {
  return safeReaddir(() =>
    readdirSync(join(configDir(), subdir), { withFileTypes: true })
      .filter((entry) => entry.isFile() && entry.name.endsWith(".md"))
      .map((entry) => entry.name)
      .toSorted(),
  );
}

/**
 * Recursively list the `.md` files under a subdirectory of the config dir, as
 * POSIX-separated paths relative to that subdirectory, sorted. Unlike
 * {@link listConfigMarkdownFiles} this DESCENDS into nested folders, so a skills
 * override can live at `skills/drums/backbeat.md` and be pulled in with
 * `@include "./drums/backbeat.md"`. Directories are skipped (only files are
 * returned); a missing subdir yields []. An unreadable nested folder is skipped
 * with a warning.
 *
 * @param subdir - Subdirectory under the config dir (e.g. "skills")
 * @returns Sorted POSIX relative paths (e.g. ["core.md", "drums/backbeat.md"])
 */
export function listConfigMarkdownFilesRecursive(subdir: string): string[] {
  const base = join(configDir(), subdir);
  // Walk by hand (not readdirSync's `recursive`) so one unreadable subfolder is
  // skipped with a warning instead of failing the whole listing. Only the root
  // dir's own error propagates.
  const walk = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
      const path = join(dir, entry.name);

      if (entry.isDirectory()) {
        return (
          skipIfUnreadable(relative(configDir(), path), () => walk(path)) ?? []
        );
      }

      return entry.isFile() && entry.name.endsWith(".md")
        ? [relative(base, path).split(sep).join("/")]
        : [];
    });

  return safeReaddir(() => walk(base).toSorted());
}

/** A config file that couldn't be removed and is still on disk. */
export class ConfigDeleteError extends Error {
  override name = "ConfigDeleteError";
}

/**
 * Delete a config markdown slot, if it exists. Used to reset an override back
 * to the built-in default (empty folder ⇒ latest built-ins). A
 * missing file is treated as already-reset, not an error. A file that can't be
 * removed warns and returns false; callers that must know check it.
 *
 * @param filename - Slot filename (e.g. "skills/barbeat-standard.md")
 * @returns True when the file is gone (deleted or already missing), false when
 *   it is still on disk
 */
export function deleteConfigMarkdown(filename: string): boolean {
  if (isConfigDirInert()) {
    return true;
  }

  const target = resolveConfigPath(filename);

  try {
    unlinkSync(target);
  } catch (error) {
    // A missing file is the normal "already reset" case. Any other error
    // (EPERM/EBUSY from a sync client or AV scanner, EACCES) leaves the file
    // on disk: warn, and tell the caller.
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
      nodeWarn(`Failed to delete ${target}: ${errorMessage(error)}`);

      return false;
    }
  }

  return true;
}

/**
 * Whether to skip real config-dir access (read, write, or reveal). True only
 * under Vitest without an explicit dir override, so the config layer is
 * inert-by-default in unit tests and never touches the developer's real
 * ~/.producer-pal.
 *
 * @returns True when config-dir side effects should be skipped
 */
export function isConfigDirInert(): boolean {
  return isHomeConfigDirInert() && scratchConfigDir() == null;
}

/**
 * Whether to skip access to the real config folder ({@link homeConfigDir}),
 * scratch or not. Machine settings live there even while an eval's scratch
 * folder is on, so they check this, not {@link isConfigDirInert}.
 *
 * @returns True under Vitest without a PRODUCER_PAL_CONFIG_DIR override
 */
export function isHomeConfigDirInert(): boolean {
  return isRunningInVitest && process.env.PRODUCER_PAL_CONFIG_DIR == null;
}

/**
 * Run a readdir-based lister behind the config-dir guards shared by the flat and
 * recursive markdown listers: inert under Vitest, a missing directory (ENOENT)
 * yields [], and any other error propagates.
 *
 * @param read - Produces the listing (invoked only when the dir is live)
 * @returns The listing, or [] when inert or the directory is absent
 */
function safeReaddir(read: () => string[]): string[] {
  if (isConfigDirInert()) {
    return [];
  }

  try {
    return read();
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return [];
    }

    throw error;
  }
}
