#!/usr/bin/env node
// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Codex (OpenAI)
// SPDX-License-Identifier: MIT

import { mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { zipFiles } from "../helpers/zip-archive.ts";
import pkg from "../../../package.json" with { type: "json" };

const { author, homepage, name, version } = pkg;
const publicDir = join(import.meta.dirname, "../../../docs/public");
const downloads = join(publicDir, "downloads");
const archive = join(downloads, "producer-pal-codex.zip");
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
    category: "Creativity",
    capabilities: ["Create tracks", "Edit MIDI notes", "Arrange clips"],
    composerIcon: `./${iconPath}`,
    logo: `./${iconPath}`,
    defaultPrompt: ["Connect to Ableton Live"],
  },
};
const mcpServers = {
  [name]: { command: "npx", args: ["-y", "producer-pal@latest"] },
};

mkdirSync(downloads, { recursive: true });
zipFiles(archive, {
  ".codex-plugin/plugin.json": Buffer.from(JSON.stringify(manifest)),
  ".mcp.json": Buffer.from(JSON.stringify({ mcpServers })),
  [iconPath]: readFileSync(join(publicDir, logo)),
});
console.log(`Generated ${archive}`);
