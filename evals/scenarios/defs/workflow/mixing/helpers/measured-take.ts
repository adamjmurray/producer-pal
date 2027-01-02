// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { type Client } from "@modelcontextprotocol/sdk/client/index.js";
import { extractToolResultText, parseToolResult } from "#evals/chat/mcp.ts";
import { TOOLS } from "#evals/shared/tool-names.ts";
import { setupCall as call } from "../analyzer-checks.ts";
import { writeWav } from "./wav-file.ts";

/** A mono recording to put on a new track. */
export interface Take {
  /** Track name; a model reads it, so keep it neutral */
  name: string;
  /** Where the new track lands */
  path: string;
  /** File name; the clip takes it, so keep it neutral too */
  file: string;
  /** The sample at a time in seconds */
  sampleAt: (t: number) => number;
}

/**
 * Add a recording to the arrangement at 1|1 on a new audio track, with a PPal
 * Analyzer after it and nothing else on the track.
 * @param client - The MCP client
 * @param take - The recording
 * @param take.name - Track name
 * @param take.path - Where the new track lands
 * @param take.file - File name
 * @param take.sampleAt - The sample at a time in seconds
 * @param seconds - Its length
 */
export async function addMeasuredTake(
  client: Client,
  { name, path, file, sampleAt }: Take,
  seconds: number,
): Promise<void> {
  const sampleFile = writeWav(file, seconds, (t) => {
    const sample = sampleAt(t);

    return [sample, sample];
  });

  await call(client, TOOLS.createTrack, { type: "audio", name });
  await removeDevices(client, path);
  await call(client, TOOLS.createClip, {
    path: `${path}[1|1]`,
    sampleFile,
    warping: false,
  });
  // A default track preset can set the fader, so set it here.
  await call(client, TOOLS.updateTrack, { path, gainDb: 0, pan: 0 });
  await call(client, TOOLS.createDevice, {
    deviceName: "PPal Analyzer",
    path: `${path}/d+`,
  });
}

/**
 * Delete every device on a new track. A default track preset can put some
 * there: an EQ ahead of the analyzer changes the readings, and a Utility offers
 * a way to turn the part down without choosing anything.
 * @param client - The MCP client
 * @param path - The track's path
 */
export async function removeDevices(
  client: Client,
  path: string,
): Promise<void> {
  const result = await client.callTool({
    name: TOOLS.readTrack,
    arguments: { path, include: ["devices"] },
  });
  const track = parseToolResult(extractToolResultText(result)) as {
    devices?: { id: string }[];
  };
  const ids = (track.devices ?? []).map((device) => device.id);

  if (ids.length > 0) {
    await call(client, TOOLS.delete, { id: ids.join(","), type: "device" });
  }
}
