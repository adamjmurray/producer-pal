// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { type Client } from "@modelcontextprotocol/sdk/client/index.js";
import { expect } from "vitest";
import { connectMcp } from "#evals/chat/mcp.ts";
import { MCP_URL } from "#evals/shared/mcp-url.ts";
import { SAMPLE_AUDIO_HEADER } from "#src/shared/config.ts";
import {
  callToolAndSettle,
  type CreateTrackResult,
  parseToolResult,
  trackIndexFromPath,
} from "../../mcp-test-helpers.ts";

export interface AudioResult {
  content: Array<{ type: string; data?: string; mimeType?: string }>;
}

/**
 * Put a file in a session clip on a new audio track.
 * @param client - Connected MCP client
 * @param sampleFile - Absolute path of the audio file
 * @returns The clip's path
 */
export async function createSampleClip(
  client: Client,
  sampleFile: string,
): Promise<string> {
  const track = parseToolResult<CreateTrackResult>(
    await callToolAndSettle(client, "ppal-create-track", {
      path: "t+",
      type: "audio",
    }),
  );
  const path = `t${trackIndexFromPath(track.path)}/s0`;

  await callToolAndSettle(client, "ppal-create-clip", { path, sampleFile });

  return path;
}

/**
 * Read a clip with sample-audio, turned on by header for this connection alone:
 * the setting itself is saved for the whole machine.
 * @param path - The clip's path
 * @returns The raw tool result
 */
export async function readSampleAudio(path: string): Promise<AudioResult> {
  const { client } = await connectMcp(MCP_URL, {
    headers: { [SAMPLE_AUDIO_HEADER]: "true" },
  });

  try {
    return (await client.callTool({
      name: "ppal-read-clip",
      arguments: { path, include: ["sample-audio"] },
    })) as AudioResult;
  } finally {
    await client.close();
  }
}

/**
 * Check that a clip's file was attached as one WAV, with no caution.
 * @param result - From {@link readSampleAudio}
 * @returns The WAV's bytes
 */
export function expectOneWav(result: AudioResult): Buffer {
  expect(parseToolResult<{ sampleAudio?: string }>(result).sampleAudio).toBe(
    "attached",
  );

  const [audio, ...others] = result.content.filter(
    ({ type }) => type === "audio",
  );
  const wav = Buffer.from(audio?.data ?? "", "base64");

  expect(others).toStrictEqual([]);
  expect(audio?.mimeType).toBe("audio/wav");
  expect(wav.toString("latin1", 0, 4)).toBe("RIFF");
  expect(wav.toString("latin1", 8, 12)).toBe("WAVE");

  return wav;
}
