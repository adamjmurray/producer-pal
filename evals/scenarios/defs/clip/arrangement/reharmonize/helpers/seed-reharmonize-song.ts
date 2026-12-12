// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

/**
 * Writing the reharmonize song into the arrangement from a scenario `setup`.
 */

import { type Client } from "@modelcontextprotocol/sdk/client/index.js";
import { extractToolResultText } from "#evals/chat/mcp.ts";
import { getNotation, setConfig } from "#evals/shared/config.ts";
import { TOOLS } from "#evals/shared/tool-names.ts";
import {
  reharmonizeSongPath,
  type SongClip,
  SONG_CLIPS,
} from "./reharmonize-song.ts";

/**
 * Create every clip of the song. Expects empty tracks, so the scenario must
 * open a fresh `basic-midi-4-track`.
 *
 * @param mcpClient - MCP client for tool calls
 */
export async function seedReharmonizeSong(mcpClient: Client): Promise<void> {
  // The song is written in bar|beat, whatever notation the run is graded in.
  const notation = await getNotation();

  await setConfig({ notation: "barbeat" });

  try {
    for (const clip of SONG_CLIPS) {
      await createSongClip(mcpClient, clip);
    }
  } finally {
    await setConfig({ notation });
  }
}

async function createSongClip(
  mcpClient: Client,
  clip: SongClip,
): Promise<void> {
  const result = await mcpClient.callTool({
    name: TOOLS.createClip,
    arguments: {
      path: reharmonizeSongPath(clip),
      name: clip.name,
      length: `${clip.bars}bar`,
      notes: clip.notes.join(" "),
    },
  });

  if (result.isError === true) {
    throw new Error(
      `seeding ${clip.name} failed: ${extractToolResultText(result)}`,
    );
  }
}
