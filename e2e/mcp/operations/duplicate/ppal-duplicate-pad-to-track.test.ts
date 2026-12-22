// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

/**
 * E2E tests for copying a drum pad's chain to a new MIDI track
 * (`toPath: "t+"`). It needs the Producer Pal remote script.
 *
 * Uses: e2e-test-set, and racks-test, whose last tracks are a group
 *
 * Run with: npm run e2e:mcp -- operations/duplicate/ppal-duplicate-pad-to-track
 */
import { describe, expect, it } from "vitest";
import {
  getToolErrorMessage,
  parseBatchResult,
  parseToolResult,
  setupMcpTestContext,
  sleep,
  trackIndexFromPath,
} from "../../mcp-test-helpers.ts";
import { RACKS_TEST_PATH } from "../../e2e-test-set.ts";
import { KIT } from "../../device/helpers/racks-test-helpers.ts";
import {
  REMOTE_SCRIPT_E2E,
  requireRemoteScript,
} from "../../device/helpers/remote-script-test-helpers.ts";

interface Entry {
  id: string;
  path: string;
}

/** e2e-test-set's Drum Rack: pads on C1, D1, D#1 and F#1. */
const RACK = "t0/d0";

describe.skipIf(!REMOTE_SCRIPT_E2E)("duplicate a drum pad to a track", () => {
  requireRemoteScript();

  const ctx = setupMcpTestContext({ once: true });

  /**
   * Call duplicate on drum pads.
   * @param path - The source pad path(s)
   * @param toPath - The destination(s)
   * @param name - Name(s) for the copies
   * @returns The raw tool result
   */
  function duplicatePad(
    path: string,
    toPath: string,
    name?: string,
  ): Promise<unknown> {
    return ctx.client!.callTool({
      name: "ppal-duplicate",
      arguments: { type: "drum-pad", path, toPath, name },
    });
  }

  /**
   * Read one object.
   * @param tool - The read tool
   * @param path - The object's path
   * @returns What the tool answered
   */
  async function read<T>(tool: string, path: string): Promise<T> {
    return parseToolResult<T>(
      await ctx.client!.callTool({ name: tool, arguments: { path } }),
    );
  }

  /**
   * How many regular tracks the Set has.
   * @returns The count
   */
  async function trackCount(): Promise<number> {
    const liveSet = parseToolResult<{ tracks?: unknown[] }>(
      await ctx.client!.callTool({
        name: "ppal-read-live-set",
        arguments: { include: ["tracks"] },
      }),
    );

    return liveSet.tracks?.length ?? 0;
  }

  it("copies a pad's chain to a new track after the last one", async () => {
    const before = await trackCount();
    const entry = parseToolResult<Entry>(
      await duplicatePad(`${RACK}/pC1`, "t+"),
    );

    expect(trackIndexFromPath(entry.path)).toBe(before);

    await sleep(150);

    expect(await trackCount()).toBe(before + 1);
    expect(
      (await read<{ type: string }>("ppal-read-device", `${entry.path}/d0`))
        .type,
    ).toContain("instrument");
    // The pad keeps its chain.
    expect(
      (await read<{ type: string }>("ppal-read-device", `${RACK}/pC1/d0`)).type,
    ).toContain("instrument");
  });

  it("names the new tracks, and takes a pad destination in the same call", async () => {
    const before = await trackCount();
    const [first, second, third] = parseBatchResult<Entry>(
      await duplicatePad(
        `${RACK}/pD1,${RACK}/pD#1,${RACK}/pC1`,
        `t+,t+,${RACK}/pC3`,
        "Snare,Clap,Kick 2",
      ),
      3,
    );

    expect(first?.path).toBe(`t${before}`);
    expect(second?.path).toBe(`t${before + 1}`);
    expect(third?.path).toBe(`${RACK}/pC3`);

    await sleep(150);

    expect(
      (await read<{ name: string }>("ppal-read-track", `t${before}`)).name,
    ).toBe("Snare");
    expect(
      (await read<{ name: string }>("ppal-read-track", `t${before + 1}`)).name,
    ).toBe("Clap");
  });

  // copy_pad layers, so a repeat would give the pad two copies of the chains.
  it("copies a pad once when the same pad is named twice, the later entry winning", async () => {
    const [first, second] = parseBatchResult<{ path: string; detail?: string }>(
      await duplicatePad(`${RACK}/pC1`, `${RACK}/pE1,${RACK}/pE1`),
      2,
    );

    expect(first?.detail).toContain("named again");
    expect(second?.path).toBe(`${RACK}/pE1`);

    const rack = parseToolResult<{
      drumPads?: { pitch?: string; chains?: unknown[] }[];
    }>(
      await ctx.client!.callTool({
        name: "ppal-read-device",
        arguments: {
          path: RACK,
          include: ["drum-pads", "chains"],
          maxDepth: 1,
        },
      }),
    );
    const source = rack.drumPads?.find(({ pitch }) => pitch === "C1");
    const copy = rack.drumPads?.find(({ pitch }) => pitch === "E1");

    expect(copy).toBeDefined();
    expect(source?.chains?.length).toBeGreaterThan(0);
    expect(copy?.chains).toHaveLength(source?.chains?.length as number);
  });

  it("refuses an empty pad without making a track", async () => {
    const before = await trackCount();

    expect(
      getToolErrorMessage(await duplicatePad(`${RACK}/pC2`, "t+")),
    ).toContain("is empty, nothing to copy");
    expect(await trackCount()).toBe(before);
  });
});

// Live puts the new track inside a group when the selected track is in one, so
// a Set that ends with a group is where appending can go wrong.
describe.skipIf(!REMOTE_SCRIPT_E2E)(
  "duplicate a drum pad to a track, in a Set ending with a group",
  () => {
    requireRemoteScript();

    const ctx = setupMcpTestContext({
      once: true,
      liveSetPath: RACKS_TEST_PATH,
    });

    /**
     * Read the Set's regular tracks.
     * @returns Each track, in order
     */
    async function readTracks(): Promise<TrackSummary[]> {
      return parseToolResult<{ tracks: TrackSummary[] }>(
        await ctx.client!.callTool({
          name: "ppal-read-live-set",
          arguments: { include: ["tracks"] },
        }),
      ).tracks;
    }

    it("puts the new track last, outside the group", async () => {
      const before = await readTracks();

      expect(before.at(-1)?.isGroupMember).toBe(true);

      const entry = parseToolResult<Entry>(
        await ctx.client!.callTool({
          name: "ppal-duplicate",
          arguments: { type: "drum-pad", path: `${KIT}/pE1`, toPath: "t+" },
        }),
      );

      expect(entry.path).toBe(`t${before.length}`);

      await sleep(150);

      const after = await readTracks();

      expect(after.map(({ id }) => id)).toStrictEqual([
        ...before.map(({ id }) => id),
        entry.id,
      ]);
      expect(after.at(-1)?.isGroupMember).toBeUndefined();
      expect(after.at(-2)?.isGroupMember).toBe(true);
    });
  },
);

interface TrackSummary {
  id: string;
  isGroupMember?: boolean;
}
