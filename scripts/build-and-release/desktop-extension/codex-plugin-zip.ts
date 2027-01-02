// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { zipFiles } from "../helpers/zip-archive.ts";
import pkg from "../../../package.json" with { type: "json" };

/** The plugin's file name, on the docs site and on a GitHub release. */
export const CODEX_ZIP_FILENAME = "producer-pal-codex.zip";

const { author, homepage, name, version } = pkg;
const publicDir = join(import.meta.dirname, "../../../docs/public");
const logo = "producer-pal-logo.png";
const iconPath = `assets/${logo}`;
const manifest = {
  name,
  version,
  description: "Compose and edit music in Ableton Live with Producer Pal.",
  author: { name: author },
  homepage,
  mcpServers: "./.mcp.json",
  interface: {
    displayName: "Producer Pal",
    shortDescription: "Make music in Ableton Live",
    longDescription:
      "Use natural language to create tracks, write MIDI notes, edit clips, and arrange music in Ableton Live.",
    developerName: author,
    websiteURL: homepage,
    category: "Creativity",
    capabilities: ["Create tracks", "Edit MIDI notes", "Arrange clips"],
    composerIcon: `./${iconPath}`,
    logo: `./${iconPath}`,
    defaultPrompt: ["Connect to Ableton Live"],
  },
};

/**
 * Write the ChatGPT desktop app plugin (Codex mode) as a zip.
 *
 * @param zipFile - Zip to write, in a folder that exists
 * @param packageSpec - What the plugin runs with npx: a package name and
 *   version, or a tarball URL
 */
export function writeCodexPluginZip(
  zipFile: string,
  packageSpec: string,
): void {
  // npm 12 refuses a tarball URL unless told to allow it; older npm ignores the flag.
  const allowUrl = packageSpec.startsWith("https://")
    ? ["--allow-remote=all"]
    : [];
  const mcpServers = {
    [name]: { command: "npx", args: ["-y", ...allowUrl, packageSpec] },
  };

  zipFiles(zipFile, {
    ".codex-plugin/plugin.json": Buffer.from(JSON.stringify(manifest)),
    ".mcp.json": Buffer.from(JSON.stringify({ mcpServers })),
    [iconPath]: readFileSync(join(publicDir, logo)),
  });
}
