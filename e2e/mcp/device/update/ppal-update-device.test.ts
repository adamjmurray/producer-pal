// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

/**
 * E2E tests for ppal-update-device tool
 * Updates device properties - these modifications persist within the session.
 *
 * Run with: npm run e2e:mcp
 */
import { describe, expect, it } from "vitest";
import {
  createTestDevice,
  createTestDeviceAt,
  getToolErrorMessage,
  isToolError,
  parseToolResult,
  parseToolResultWithWarnings,
  setupMcpTestContext,
  type SkippedTargetResult,
  sleep,
} from "../../mcp-test-helpers";
import { LIVE_13_OR_NEWER } from "../../e2e-test-set.ts";
import { readTrackMixerId } from "../helpers/track-mixer-id-test-helpers.ts";
import {
  callForParams,
  expectSkipThenValue,
} from "../helpers/device-param-test-helpers.ts";

const ctx = setupMcpTestContext();

/** Why gain or pan on a MIDI Effect Rack chain is refused. */
const NO_SUCH_CONTROL = "was not changed — there is no such control here";

/**
 * An Audio Effect Rack on track 0, wrapped around one device.
 * @returns The rack's id
 */
async function rackWithOneChain(): Promise<string> {
  const deviceId = await createTestDevice(ctx.client!, "Compressor", "t0");
  const wrapped = parseToolResult<WrapResult>(
    await ctx.client!.callTool({
      name: "ppal-update-device",
      arguments: { id: deviceId, wrapInRack: true },
    }),
  );

  await sleep(150);

  return wrapped.id;
}

/**
 * Read a device's name back from Live, once it has settled.
 * @param deviceId - The device's id
 * @returns The device's name
 */
async function readDeviceName(deviceId: string): Promise<string | undefined> {
  await sleep(100);

  const device = parseToolResult<ReadDeviceResult>(
    await ctx.client!.callTool({
      name: "ppal-read-device",
      arguments: { id: deviceId },
    }),
  );

  return device.name;
}

/**
 * Read a rack's macros and variations back from Live, once it has settled.
 * @param rackId - The rack's id
 * @returns The rack
 */
async function readRackParams(rackId: string): Promise<ReadDeviceResult> {
  await sleep(150);

  return parseToolResult<ReadDeviceResult>(
    await ctx.client!.callTool({
      name: "ppal-read-device",
      arguments: { id: rackId, include: ["params"] },
    }),
  );
}

describe("ppal-update-device", () => {
  it("updates device name and collapsed state", async () => {
    // Setup: Create a Compressor on track 0
    const deviceId = await createTestDevice(ctx.client!, "Compressor", "t0");

    // Test 1: Update device name
    await ctx.client!.callTool({
      name: "ppal-update-device",
      arguments: { id: deviceId, name: "My Compressor" },
    });

    await sleep(100);
    const afterName = await ctx.client!.callTool({
      name: "ppal-read-device",
      arguments: { id: deviceId },
    });
    const namedDevice = parseToolResult<ReadDeviceResult>(afterName);

    expect(namedDevice.name).toBe("My Compressor");

    // Test 2: Update collapsed state (collapsed is not returned by read-device,
    // so we just verify the update calls succeed without error)
    await ctx.client!.callTool({
      name: "ppal-update-device",
      arguments: { id: deviceId, collapsed: true },
    });

    // Test 3: Update collapsed state to false (restore)
    await ctx.client!.callTool({
      name: "ppal-update-device",
      arguments: { id: deviceId, collapsed: false },
    });
  });

  it("updates device parameters", async () => {
    // Setup: Create a Compressor on track 0
    const deviceId = await createTestDevice(ctx.client!, "Compressor", "t0");

    // Test 1: Get params and update a numeric param value
    const paramsResult = await ctx.client!.callTool({
      name: "ppal-read-device",
      arguments: {
        id: deviceId,
        include: ["param-values"],
        paramSearch: "ratio",
      },
    });
    const deviceWithParams = parseToolResult<ReadDeviceResult>(paramsResult);

    expect(deviceWithParams.parameters).toBeDefined();

    const ratioParam = deviceWithParams.parameters?.find((p) =>
      p.name.toLowerCase().includes("ratio"),
    );

    expect(ratioParam).toBeDefined();

    // Update the ratio parameter by name
    const newRatio = 4;

    await ctx.client!.callTool({
      name: "ppal-update-device",
      arguments: {
        id: deviceId,
        params: [{ name: ratioParam!.name, value: String(newRatio) }],
      },
    });

    await sleep(100);
    const afterParam = await ctx.client!.callTool({
      name: "ppal-read-device",
      arguments: {
        id: deviceId,
        include: ["param-values"],
        paramSearch: "ratio",
      },
    });
    const updatedDevice = parseToolResult<ReadDeviceResult>(afterParam);
    const updatedRatio = updatedDevice.parameters?.find((p) =>
      p.name.toLowerCase().includes("ratio"),
    );

    expect(updatedRatio?.value).toBe(newRatio);

    // Test 2: Update device by path instead of ID
    // Note: Single device updates return an unwrapped object, not an array
    const byPathResult = await ctx.client!.callTool({
      name: "ppal-update-device",
      arguments: { path: "t0/d0", name: "Path Updated" },
    });
    const byPath = parseToolResult<UpdateDeviceResult | UpdateDeviceResult[]>(
      byPathResult,
    );

    // Result may be single object (unwrapped) or array depending on count
    const byPathArray = Array.isArray(byPath) ? byPath : [byPath];

    expect(byPathArray.length).toBeGreaterThan(0);
    expect(byPathArray[0]!.id).toBeDefined();
  });

  // A params list that came back a name short leaves the caller diffing its
  // own request to work out which entry vanished.
  it("reports a param name that matched nothing, beside one that landed", async () => {
    const deviceId = await createTestDevice(ctx.client!, "Compressor", "t0");
    const updated = await callForParams(ctx.client!, "ppal-update-device", {
      id: deviceId,
      params: [
        { name: "Nope", value: "1" },
        { name: "Ratio", value: "4" },
      ],
    });

    expectSkipThenValue(updated, "Nope", { name: "Ratio" });
  });

  it("updates multiple devices in batch", async () => {
    // Setup: Create two devices on track 0
    const deviceId = await createTestDevice(ctx.client!, "Compressor", "t0");
    const deviceId2 = await createTestDevice(ctx.client!, "EQ Eight", "t0");

    // Test 1: Update multiple via comma-separated IDs
    const batchResult = await ctx.client!.callTool({
      name: "ppal-update-device",
      arguments: { id: `${deviceId}, ${deviceId2}`, name: "Batch Renamed" },
    });
    const batch = parseToolResult<UpdateDeviceResult[]>(batchResult);

    expect(Array.isArray(batch)).toBe(true);
    expect(batch).toHaveLength(2);

    // Test 2: the only target named isn't there, so the call is refused
    const nonExistentResult = await ctx.client!.callTool({
      name: "ppal-update-device",
      arguments: { id: "99999", name: "Won't Work" },
    });

    expect(isToolError(nonExistentResult)).toBe(true);
    expect(getToolErrorMessage(nonExistentResult)).toContain(
      'id "99999" does not exist',
    );
  });

  /**
   * Update every target named and parse the entries, which must not warn: a
   * target's own entry is where anything about it belongs.
   * @param args - ppal-update-device arguments
   * @returns One entry per target named
   */
  async function updateTargets(
    args: Record<string, unknown>,
  ): Promise<Array<UpdateDeviceResult | SkippedTargetResult>> {
    return parseToolResult<Array<UpdateDeviceResult | SkippedTargetResult>>(
      await ctx.client!.callTool({
        name: "ppal-update-device",
        arguments: args,
      }),
    );
  }

  // Every target named gets an entry, in order, so a paired name list can't
  // slide onto the wrong device when one of them is missing.
  it("keeps a slot for a device it couldn't reach, and warns nowhere", async () => {
    const deviceId = await createTestDevice(ctx.client!, "Compressor", "t0");
    const entries = await updateTargets({
      id: `${deviceId},99999`,
      name: "Reached,Nowhere",
    });

    expect(entries).toStrictEqual([
      expect.objectContaining({ id: deviceId }),
      { id: "99999", ok: false, detail: 'id "99999" does not exist' },
    ]);

    expect(await readDeviceName(deviceId)).toBe("Reached");
  });

  it("reports a path that names no device in its own slot", async () => {
    const deviceId = await createTestDevice(ctx.client!, "Compressor", "t0");
    // One name for both targets, so only the one it reaches is renamed.
    const entries = await updateTargets({
      id: deviceId,
      path: "t99/d99",
      name: "Reached By Id",
    });

    expect(entries).toStrictEqual([
      expect.objectContaining({ id: deviceId }),
      { path: "t99/d99", ok: false, detail: 'nothing at path "t99/d99"' },
    ]);
  });

  it("keeps a slot for a track mixer id, which is not a device", async () => {
    const deviceId = await createTestDevice(ctx.client!, "Compressor", "t0");
    const mixerId = await readTrackMixerId(ctx.client!, 0);
    const entries = await updateTargets({
      id: `${mixerId},${deviceId}`,
      name: "Nope,Reached",
    });

    expect(entries).toStrictEqual([
      { id: mixerId, ok: false, detail: expect.stringContaining("mixer") },
      expect.objectContaining({ id: deviceId }),
    ]);

    expect(await readDeviceName(deviceId)).toBe("Reached");
  });

  it("wraps a device in a rack and manages macros and variations", async () => {
    // Wrapping and rack variation/macro operations mutate real Live rack state
    // (variation_count, visible_macro_count) that mocked unit tests can't model.
    const compressorId = await createTestDevice(
      ctx.client!,
      "Compressor",
      "t0",
    );

    // Wrap the device in an auto-detected Audio Effect Rack
    const wrapResult = parseToolResult<WrapResult>(
      await ctx.client!.callTool({
        name: "ppal-update-device",
        arguments: { id: compressorId, wrapInRack: true },
      }),
    );

    expect(wrapResult.id).toBeDefined();
    expect(wrapResult.deviceCount).toBe(1);

    const rackId = wrapResult.id;

    await sleep(100);

    // The rack should contain the wrapped device in a chain
    const rackRead = parseToolResult<ReadDeviceResult>(
      await ctx.client!.callTool({
        name: "ppal-read-device",
        arguments: { id: rackId, include: ["chains"], maxDepth: 1 },
      }),
    );

    expect(rackRead.chains?.length).toBeGreaterThan(0);

    // Set visible macro count (macros come in pairs)
    await ctx.client!.callTool({
      name: "ppal-update-device",
      arguments: { id: rackId, macroCount: 4 },
    });

    await sleep(100);
    const afterMacroCount = parseToolResult<ReadDeviceResult>(
      await ctx.client!.callTool({
        name: "ppal-read-device",
        arguments: { id: rackId, include: ["params"] },
      }),
    );

    expect(afterMacroCount.macros?.count).toBe(4);

    // Create two macro variations
    await ctx.client!.callTool({
      name: "ppal-update-device",
      arguments: { id: rackId, macroVariation: "create" },
    });
    await sleep(100);
    await ctx.client!.callTool({
      name: "ppal-update-device",
      arguments: { id: rackId, macroVariation: "create" },
    });
    await sleep(100);

    const afterCreate = parseToolResult<ReadDeviceResult>(
      await ctx.client!.callTool({
        name: "ppal-read-device",
        arguments: { id: rackId, include: ["params"] },
      }),
    );

    expect(afterCreate.variations?.count).toBe(2);

    // Delete the first variation
    await ctx.client!.callTool({
      name: "ppal-update-device",
      arguments: {
        id: rackId,
        macroVariation: "delete",
        macroVariationIndex: 0,
      },
    });
    await sleep(100);

    const afterDelete = parseToolResult<ReadDeviceResult>(
      await ctx.client!.callTool({
        name: "ppal-read-device",
        arguments: { id: rackId, include: ["params"] },
      }),
    );

    expect(afterDelete.variations?.count).toBe(1);
  });

  // The macro count comes back from Live's own `visible_macro_count`, after it
  // has rounded an odd count up to the next even one.
  it("rounds an odd macroCount up and says so on the rack's entry", async () => {
    const rackId = await rackWithOneChain();

    const result = await ctx.client!.callTool({
      name: "ppal-update-device",
      arguments: { id: rackId, macroCount: 3 },
    });

    // The count landed, just not the one asked for, so there is no `ok`.
    expect(parseToolResult<UpdateDeviceResult>(result).detail).toBe(
      "macroCount rounded from 3 to 4 (macros come in pairs)",
    );

    expect((await readRackParams(rackId)).macros?.count).toBe(4);
  });

  // Live can show exactly 1 macro, so 1 lands as asked and says nothing.
  it("lands macroCount 1 on 1 with nothing to report", async () => {
    const rackId = await rackWithOneChain();

    const result = await ctx.client!.callTool({
      name: "ppal-update-device",
      arguments: { id: rackId, macroCount: 1 },
    });

    expect(parseToolResult<UpdateDeviceResult>(result).detail).toBeUndefined();
    expect((await readRackParams(rackId)).macros?.count).toBe(1);
  });

  // The pair says nothing about any one device, so a reading it can't be given
  // is refused before any target is touched.
  it.each([
    [
      { macroVariationIndex: 0 },
      'macroVariationIndex is only for macroVariation "load" or "delete"; this call has no macroVariation',
    ],
    [
      { macroVariation: "load" },
      "macroVariation 'load' requires macroVariationIndex",
    ],
    [
      { macroVariation: "create", macroVariationIndex: 0 },
      'macroVariationIndex is only for macroVariation "load" or "delete"; this call has macroVariation "create"',
    ],
  ])("refuses the contradictory macro variation args %o", async (args, why) => {
    const rackId = await rackWithOneChain();

    const result = await ctx.client!.callTool({
      name: "ppal-update-device",
      arguments: { id: rackId, ...args },
    });

    expect(isToolError(result)).toBe(true);
    expect(getToolErrorMessage(result)).toContain(why);

    // Nothing was written, so no variation was stored on the way to the error.
    expect((await readRackParams(rackId)).variations?.count ?? 0).toBe(0);
  });

  // The count comes back off Live's own `visible_macro_count`. This rack has no
  // mappings, so both writes land exactly and the entry says nothing.
  it("raises and lowers macroCount with nothing to report", async () => {
    const rackId = await rackWithOneChain();

    for (const macroCount of [8, 2]) {
      const written = parseToolResultWithWarnings<UpdateDeviceResult>(
        await ctx.client!.callTool({
          name: "ppal-update-device",
          arguments: { id: rackId, macroCount },
        }),
      );

      expect(written.data.detail).toBeUndefined();
      expect(written.warnings).toStrictEqual([]);
      expect((await readRackParams(rackId)).macros?.count).toBe(macroCount);
    }
  });

  /**
   * Set a rack's macro count.
   * @param rackId - The rack
   * @param macroCount - The count to ask for
   * @returns The entry's detail, and the count the rack then shows
   */
  async function setMacroCount(
    rackId: string,
    macroCount: number,
  ): Promise<{ detail?: string; count?: number }> {
    const { detail } = parseToolResult<UpdateDeviceResult>(
      await ctx.client!.callTool({
        name: "ppal-update-device",
        arguments: { id: rackId, macroCount },
      }),
    );

    return { detail, count: (await readRackParams(rackId)).macros?.count };
  }

  // Live 12 steps the count by 2, up to 16.
  it.skipIf(LIVE_13_OR_NEWER)(
    "refuses a macroCount above 16 and lands 16 exactly on Live 12",
    async () => {
      const rackId = await rackWithOneChain();
      const refused = await ctx.client!.callTool({
        name: "ppal-update-device",
        arguments: { id: rackId, macroCount: 32 },
      });

      expect(isToolError(refused)).toBe(true);
      expect(getToolErrorMessage(refused)).toContain(
        "macroCount 32 is above the most this rack has (16)",
      );
      expect((await readRackParams(rackId)).macros?.count).toBe(8);

      for (const macroCount of [16, 14, 16]) {
        expect(await setMacroCount(rackId, macroCount)).toStrictEqual({
          detail: undefined,
          count: macroCount,
        });
      }
    },
  );

  // Live 13 has 32 macros and nothing between 14 and 32.
  it.skipIf(!LIVE_13_OR_NEWER)(
    "says where macroCount landed when Live 13 steps past it",
    async () => {
      const rackId = await rackWithOneChain();

      expect(await setMacroCount(rackId, 32)).toStrictEqual({
        detail: undefined,
        count: 32,
      });
      expect(await setMacroCount(rackId, 16)).toStrictEqual({
        detail:
          "macroCount landed at 14, not 16: Live goes from 32 straight to 14",
        count: 14,
      });
      expect(await setMacroCount(rackId, 16)).toStrictEqual({
        detail:
          "macroCount landed at 32, not 16: Live goes from 14 straight to 32",
        count: 32,
      });
    },
  );

  // A reason names the object the way the tools publish it, never by Live's
  // class name.
  it("says a rack-only param can't be set on a chain", async () => {
    const written = parseToolResultWithWarnings<UpdateDeviceResult>(
      await ctx.client!.callTool({
        name: "ppal-update-device",
        arguments: { path: "t6/d0/c0", name: "Chain One", macroCount: 4 },
      }),
    );

    // The name landed, so the refused param rides along as a reason.
    expect(written.data.detail).toBe(
      "macroCount ignored: can't be set on a chain",
    );
    expect(written.warnings).toStrictEqual([]);
  });

  // t2/d0 is the Set's MIDI Effect Rack, whose chains have no volume or pan.
  it("refuses gainDb on a MIDI Effect Rack chain, and still renames it", async () => {
    const written = parseToolResultWithWarnings<UpdateDeviceResult>(
      await ctx.client!.callTool({
        name: "ppal-update-device",
        arguments: { path: "t2/d0/c0", name: "Renamed Chain", gainDb: -6 },
      }),
    );

    expect(written.data.detail).toContain(`gainDb ${NO_SUCH_CONTROL}`);
    expect(written.data).not.toHaveProperty("gainDb");
    expect(written.warnings).toStrictEqual([]);

    await sleep(100);

    const rack = parseToolResult<ReadDeviceResult>(
      await ctx.client!.callTool({
        name: "ppal-read-device",
        arguments: { path: "t2/d0", include: ["chains"] },
      }),
    );

    expect(rack.type).toBe("midi-effect-rack");
    expect(rack.chains?.[0]).toHaveProperty("name", "Renamed Chain");
  });

  it("fails a call that only sets pan on a MIDI Effect Rack chain", async () => {
    const result = await ctx.client!.callTool({
      name: "ppal-update-device",
      arguments: { path: "t2/d0/c0", pan: 0.5 },
    });

    expect(isToolError(result)).toBe(true);
    expect(getToolErrorMessage(result)).toContain(`pan ${NO_SUCH_CONTROL}`);
  });

  it("refuses a call that names a device and asks nothing of it", async () => {
    const path = await createTestDeviceAt(ctx.client!, "Compressor", "t0");

    const result = await ctx.client!.callTool({
      name: "ppal-update-device",
      arguments: { path, force: true },
    });

    expect(isToolError(result)).toBe(true);
    expect(getToolErrorMessage(result)).toContain("nothing to update");
  });

  it("names path, not id, when a path-only call's lists disagree", async () => {
    const pathA = await createTestDeviceAt(ctx.client!, "Compressor", "t0");
    const pathB = await createTestDeviceAt(ctx.client!, "Compressor", "t1");

    const result = await ctx.client!.callTool({
      name: "ppal-update-device",
      arguments: { path: `${pathA},${pathB}`, name: "A,B,C" },
    });

    expect(isToolError(result)).toBe(true);
    expect(getToolErrorMessage(result)).toContain(
      "path names 2 entries but name names 3 entries.",
    );
  });
});

interface ReadDeviceResult {
  id: string;
  type?: string;
  name?: string;
  collapsed?: boolean;
  parameters?: Array<{
    id: string;
    name: string;
    value?: number | string;
  }>;
  chains?: unknown[];
  macros?: { count: number; hasMappings?: boolean; mapped?: number[] };
  variations?: { count: number; selected: number };
}

interface UpdateDeviceResult {
  id: string;
  detail?: string;
  params?: Array<{
    id?: string;
    name: string;
    value?: number | string;
    detail?: string;
  }>;
}

interface WrapResult {
  id: string;
  type: string;
  deviceCount: number;
}
