// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

/**
 * Tracks the recording suites make and clean up: created through the tools,
 * armed with ppal-update-track.
 */
import { type Client } from "@modelcontextprotocol/sdk/client/index.js";
import { type TestContext, afterEach, beforeEach } from "vitest";
import { liveApi } from "../../clip/helpers/arrangement-lane-test-helpers.ts";
import {
  type CreateTrackResult,
  type McpTestContext,
  parseToolResult,
  setConfig,
  sleep,
} from "../../mcp-test-helpers.ts";
import { playbackCalls } from "../../control/helpers/playback-test-helpers.ts";

/**
 * Skip a test that records when Live's Count-In is on: it is a Live
 * preference, and playback refuses record with it on. Needs ppal-live-api.
 * @param client - Connected MCP client
 * @param testCtx - The running test's context
 */
export async function skipWithCountIn(
  client: Client,
  testCtx: TestContext,
): Promise<void> {
  const read = await liveApi(client, "live_set", [
    { type: "get-property", property: "count_in_duration" },
  ]);

  testCtx.skip(
    (read.results[0] as number) > 0,
    "Live's Count-In is on; set it to None (Settings > Record, Warp & Launch) to run recording tests",
  );
}

/**
 * Create a track, armed unless asked not to.
 * @param client - Connected MCP client
 * @param type - The track's type
 * @param options - What to call it, and whether to arm it (default true)
 * @param options.name - Its name
 * @param options.arm - Whether to arm it
 * @returns The track
 */
export async function createTestTrack(
  client: Client,
  type: "audio" | "midi",
  { name = "Take", arm = true }: { name?: string; arm?: boolean } = {},
): Promise<CreateTrackResult> {
  const created = parseToolResult<CreateTrackResult>(
    await client.callTool({
      name: "ppal-create-track",
      arguments: { type, name },
    }),
  );

  if (arm) {
    parseToolResult(
      await client.callTool({
        name: "ppal-update-track",
        arguments: { id: created.id, arm: true },
      }),
    );
    await sleep(100);
  }

  return created;
}

/**
 * Delete the tracks a test made.
 * @param client - Connected MCP client
 * @param tracks - The tracks; emptied once they are gone
 */
async function deleteTestTracks(
  client: Client,
  tracks: CreateTrackResult[],
): Promise<void> {
  if (tracks.length === 0) {
    return;
  }

  await client.callTool({
    name: "ppal-delete",
    arguments: { id: tracks.map(({ id }) => id).join(","), type: "track" },
  });
  tracks.length = 0;
}

/**
 * Set up a playback suite: ppal-live-api on before each test, and after each
 * the transport stopped and the suite's tracks deleted.
 * @param ctx - The MCP test context the suite set up
 * @returns The list to add each track the test makes to
 */
export function usePlaybackTestTracks(
  ctx: McpTestContext,
): CreateTrackResult[] {
  const tracks: CreateTrackResult[] = [];

  beforeEach(async () => {
    // The config resets before each test, which hides ppal-live-api.
    await setConfig({ liveApiEnabled: true });
    await sleep(50);
  });

  afterEach(async () => {
    await playbackCalls(ctx).callPlayback({ action: "stop" });
    await deleteTestTracks(ctx.client!, tracks);
  });

  return tracks;
}

/**
 * Set up a playback suite, as usePlaybackTestTracks does, for tests that make
 * their own tracks.
 * @param ctx - The MCP test context the suite set up
 * @returns Makes a track of a type, armed unless told not to, and gives its
 *   path; it is deleted after the test
 */
export function playbackTrackMaker(
  ctx: McpTestContext,
): (type: "audio" | "midi", arm?: boolean) => Promise<string> {
  const tracks = usePlaybackTestTracks(ctx);

  return async (type, arm = true) => {
    const created = await createTestTrack(ctx.client!, type, { arm });

    tracks.push(created);

    return created.path!;
  };
}
