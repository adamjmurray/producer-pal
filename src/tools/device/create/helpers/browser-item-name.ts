// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

// How a device name is matched against the items in Live's browser. Node looks
// the item up with these; V8 uses them to tell what a call named. No imports, so
// both can use it.

/** Browser sections, as the remote script's `type` and as Live labels them. */
export const SECTIONS = [
  { type: "plugin", label: "Plug-Ins" },
  { type: "mfl-device", label: "Max for Live" },
  { type: "instrument", label: "Instruments" },
  { type: "audio-effect", label: "Audio Effects" },
  { type: "midi-effect", label: "MIDI Effects" },
] as const;

export type Section = (typeof SECTIONS)[number];

/** Browser names that are really filenames. */
const FILE_SUFFIX = /\.(?:amxd|adg|adv)$/;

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
export function spelledName(name: string): string {
  return pathSegment(name.trim().normalize("NFC")).toLowerCase();
}

/**
 * A name with its spaces removed, for matching a name typed with a space Live's
 * name doesn't have ("Valhalla Supermassive" for "ValhallaSupermassive"), or
 * without one it does. Only a fallback: a name that matches as spelled wins.
 * @param name - A name, already folded for comparing
 * @returns It without whitespace
 */
export function spacelessName(name: string): string {
  return name.replaceAll(/\s+/g, "");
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

// Live's database and browser show a ":" in a macOS file name as "/", so a "/"
// in a name isn't a folder break. Paths write it back as ":", which keeps "/"
// for separators only and gives the real file name on disk. Windows names hold
// neither character. The remote script's browser.py follows the same rule.
// Accents stay as stored: some file systems treat composed and decomposed
// accents as different names, so compose only to compare.

/**
 * A name as a path segment, "/" written as ":".
 * @param name - A name from Live's database or browser
 * @returns The segment
 */
export function pathSegment(name: string): string {
  return name.replaceAll("/", ":");
}

/**
 * The name Live's database stores for a path segment.
 * @param segment - One segment of a path, not a drive root
 * @returns The name, with ":" as Live shows it
 */
export function nameFromPathSegment(segment: string): string {
  return segment.replaceAll(":", "/");
}
