// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

/**
 * E2E tests for ppal-read-live-set tool
 * Uses: e2e-test-set (12 tracks + 2 returns, 8 scenes)
 * See: e2e/live-sets/specs/e2e-test-set-spec.md
 *
 * Run with: npm run e2e:mcp
 */
import { describe, expect, it } from "vitest";
import {
  parseToolResult,
  readLocators,
  setupMcpTestContext,
  sleep,
} from "../mcp-test-helpers";

const ctx = setupMcpTestContext({ once: true });

const IS_WINDOWS = process.platform === "win32";

describe("ppal-read-live-set", () => {
  it("reads basic live set info and tracks", async () => {
    // Test 1: Default call (no include param) - returns counts, not arrays
    const defaultResult = await ctx.client!.callTool({
      name: "ppal-read-live-set",
      arguments: {},
    });
    const defaultParsed = parseToolResult<ReadLiveSetResult>(defaultResult);

    // Basic live set info (id is not included by default)
    expect(defaultParsed.tempo).toBeGreaterThan(0);
    expect(defaultParsed.timeSignature).toMatch(/^\d+\/\d+$/);
    expect(typeof defaultParsed.sceneCount).toBe("number");
    expect(defaultParsed.sceneCount).toBeGreaterThanOrEqual(1);

    // Default returns counts, not track arrays
    expect(typeof defaultParsed.regularTrackCount).toBe("number");
    expect(defaultParsed.regularTrackCount).toBe(12);
    expect(defaultParsed.tracks).toBeUndefined();
    expect(defaultParsed).not.toHaveProperty("recordMode");
    expect(defaultParsed).not.toHaveProperty("countIn");

    const recording = await ctx.client!.callTool({
      name: "ppal-read-live-set",
      arguments: { include: ["recording"] },
    });

    const recordingParsed = parseToolResult<ReadLiveSetResult>(recording);

    expect(recordingParsed).toHaveProperty("recordMode", false);
    // Count-In is a per-machine preference the API can't set.
    expect(["none", "1bar", "2bar", "4bar"]).toContain(recordingParsed.countIn);

    // Test 2: With include: ["tracks"] - returns full track array
    const tracksResult = await ctx.client!.callTool({
      name: "ppal-read-live-set",
      arguments: { include: ["tracks"] },
    });
    const tracksParsed = parseToolResult<ReadLiveSetResult>(tracksResult);

    expect(Array.isArray(tracksParsed.tracks)).toBe(true);
    expect(tracksParsed.tracks?.length).toBe(12);

    // Verify track structure
    const firstTrack = tracksParsed.tracks?.[0];

    expect(firstTrack?.id).toBeDefined();
    expect(typeof firstTrack?.name).toBe("string");
    expect(["midi", "audio"]).toContain(firstTrack?.type);
    expect(firstTrack?.path).toBe("t0");

    // Instrument is always included when the track has one
    expect(firstTrack?.instrument).toBeDefined();
  });

  it("reads live set with scenes include", async () => {
    // Test: With scenes include
    const scenesResult = await ctx.client!.callTool({
      name: "ppal-read-live-set",
      arguments: { include: ["scenes"] },
    });
    const scenesParsed = parseToolResult<ReadLiveSetResult>(scenesResult);

    expect(Array.isArray(scenesParsed.scenes)).toBe(true);
    expect(scenesParsed.scenes?.length).toBeGreaterThanOrEqual(1);

    const firstScene = scenesParsed.scenes?.[0];

    expect(firstScene?.id).toBeDefined();
    expect(typeof firstScene?.name).toBe("string");
    expect(firstScene?.path).toBe("s0");
  });

  it("reads return tracks and locators", async () => {
    // Test 1: With tracks include - verify return tracks
    const returnResult = await ctx.client!.callTool({
      name: "ppal-read-live-set",
      arguments: { include: ["tracks"] },
    });
    const returnParsed = parseToolResult<ReadLiveSetResult>(returnResult);

    // Return tracks: 2 in e2e-test-set (A-Delay, B-Reverb)
    expect(Array.isArray(returnParsed.returnTracks)).toBe(true);
    expect(returnParsed.returnTracks?.length).toBe(2);

    // Test 2: With locators include
    const locatorsResult = await ctx.client!.callTool({
      name: "ppal-read-live-set",
      arguments: { include: ["locators"] },
    });
    const locatorsParsed = parseToolResult<ReadLiveSetResult>(locatorsResult);

    // 4 locators in e2e-test-set: Intro@1|1, Verse@9|1, Chorus@17|1, Bridge@33|1
    expect(Array.isArray(locatorsParsed.locators)).toBe(true);
    expect(locatorsParsed.locators?.length).toBe(4);
    expect(locatorsParsed.locators?.[0]?.name).toBe("Intro");
    expect(locatorsParsed.locators?.[0]?.time).toBe("1|1");
    expect(locatorsParsed.locators?.[1]?.name).toBe("Verse");
    expect(locatorsParsed.locators?.[1]?.time).toBe("9|1");
    // The token to send back, so a caller names the section instead of the bar.
    expect(locatorsParsed.locators?.[1]?.position).toBe("loc:Verse");
  });

  // An all-digit name resolves as an id, which points at whichever locator
  // carries it (999999 is past any id Live hands out here).
  it("falls back to the ID for a locator named like an ID", async () => {
    await expectIdPosition("999999", "999999");
  });

  // A trailing backslash escapes the comma after it in a list. Live stores the
  // name as sent, but Max misreads it: macOS drops one of two backslashes, so
  // the name sent there doubles it, and Windows reads this one as "Ends:/", so
  // the test fails there until that's fixed. A retry would hide the fix: this
  // file fails every retry, which would count as the expected failure.
  it(
    "falls back to the ID for a locator whose name ends in a backslash",
    { fails: IS_WINDOWS, retry: 0 },
    async () => {
      await expectIdPosition(IS_WINDOWS ? "Ends\\" : "Ends\\\\", "Ends\\");
    },
  );

  // The whole point of Live's own id: a caller can send one back a turn later.
  it("keeps a locator's ID when an earlier locator is deleted", async () => {
    await ctx.client!.callTool({
      name: "ppal-update-live-set",
      arguments: {
        locatorOperation: "create",
        locatorTime: "3|1,4|1",
        locatorName: "First,Second",
      },
    });
    await sleep(100);

    try {
      const before = await readLocators(ctx.client!);
      const first = before.find((l) => l.name === "First");
      const second = before.find((l) => l.name === "Second");

      expect(first).toBeDefined();
      expect(second).toBeDefined();

      const deletedFirst = parseToolResult<{ locator: { id: string } }>(
        await ctx.client!.callTool({
          name: "ppal-update-live-set",
          arguments: { locatorOperation: "delete", locatorId: first!.id },
        }),
      );

      expect(deletedFirst.locator.id).toBe(first!.id);
      await sleep(100);

      const after = await readLocators(ctx.client!);

      expect(after.find((l) => l.name === "First")).toBeUndefined();
      // The survivor kept the id it was read with, so it is still addressable.
      expect(after.find((l) => l.name === "Second")?.id).toBe(second!.id);

      const deletedSecond = parseToolResult<{ locator: { id: string } }>(
        await ctx.client!.callTool({
          name: "ppal-update-live-set",
          arguments: { locatorOperation: "delete", locatorId: second!.id },
        }),
      );

      expect(deletedSecond.locator.id).toBe(second!.id);
      await sleep(100);
      const left = await readLocators(ctx.client!);

      expect(left.find((l) => l.name === "Second")).toBeUndefined();
    } finally {
      await ctx.client!.callTool({
        name: "ppal-update-live-set",
        arguments: { locatorOperation: "delete", locatorTime: "3|1,4|1" },
      });
    }
  });
});

/**
 * Type for ppal-read-live-set result
 */
interface ReadLiveSetResult {
  id?: string;
  name?: string;
  tempo: number;
  timeSignature: string;
  sceneCount?: number;
  countIn?: string;
  regularTrackCount?: number;
  scenes?: Array<{ id: string; name: string; path: string }>;
  tracks?: Array<{
    id: string;
    name: string;
    type: "midi" | "audio";
    path: string;
    instrument?: { id: string; name: string } | null;
  }>;
  returnTracks?: Array<{ id: string; name: string; path: string }>;
  locators?: Array<{
    id: string;
    name: string;
    time: string;
    position: string;
  }>;
}

/**
 * Create a locator and check that its position falls back to its ID.
 * @param sent - The name to send
 * @param name - The name it reads back with
 */
async function expectIdPosition(sent: string, name: string): Promise<void> {
  await ctx.client!.callTool({
    name: "ppal-update-live-set",
    arguments: {
      locatorOperation: "create",
      locatorTime: "2|1",
      locatorName: sent,
    },
  });
  await sleep(100);

  try {
    const parsed = parseToolResult<ReadLiveSetResult>(
      await ctx.client!.callTool({
        name: "ppal-read-live-set",
        arguments: { include: ["locators"] },
      }),
    );
    const named = parsed.locators?.find((l) => l.name === name);

    expect(named).toBeDefined();
    expect(named!.position).toBe(`loc:${named!.id}`);
    expect(named!.id).not.toBe(name);
  } finally {
    await ctx.client!.callTool({
      name: "ppal-update-live-set",
      arguments: { locatorOperation: "delete", locatorTime: "2|1" },
    });
  }
}
