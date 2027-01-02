// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

/**
 * E2E tests that a device or chain copy comes without the original's
 * arrangement automation, which the original keeps, and that its entry says so.
 *
 * An effect is copied by the remote script when it's running, and through a
 * temp track when it isn't; an instrument and a chain's devices always go
 * through a temp track.
 *
 * The lanes come from arrangement recording, which only works in real time.
 * Uses: e2e-test-set, on tracks made here; t10 is disarmed to record.
 *
 * Run with: npm run e2e:mcp -- ppal-duplicate-device-automation
 */
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  createMidiTrack,
  createTestDeviceAt,
  parseToolResult,
  setConfig,
  setupMcpTestContext,
  sleep,
} from "../../mcp-test-helpers.ts";
import { callTool } from "../../clip/helpers/arrangement-clip-query-test-helpers.ts";
import { liveApi } from "../../clip/helpers/arrangement-lane-test-helpers.ts";
import {
  recordArrangementLanes,
  setProperty,
} from "../../live-set/helpers/arrangement-recording-test-helpers.ts";

const ctx = setupMcpTestContext({ once: true });

const DEVICE_NOTE = "any automation on the device wasn't copied";
const CHAIN_NOTE = "any automation on the chain and its devices wasn't copied";

/** `automation_state`: no lane, and a lane that plays. */
const NO_LANE = 0;
const LANE = 1;

interface Entry {
  id: string;
  path: string;
  detail?: string;
}

/**
 * Call a write tool, parse its lone entry and let Live settle.
 * @param tool - Tool name
 * @param args - Tool arguments
 * @returns The entry
 */
async function write(
  tool: string,
  args: Record<string, unknown>,
): Promise<Entry> {
  const entry = parseToolResult<Entry>(await callTool(ctx.client!, tool, args));

  // automation_state updates on Live's next tick (~100 ms).
  await sleep(250);

  return entry;
}

/**
 * The Live path of a device's first parameter, Device On. Every device has it.
 * @param path - The device's path, through tracks, devices and chains only
 * @returns The parameter's Live path
 */
function deviceOn(path: string): string {
  const device = path
    .replace(/^t(\d+)/, "live_set tracks $1")
    .replaceAll(/\/d(\d+)/g, " devices $1")
    .replaceAll(/\/c(\d+)/g, " chains $1");

  return `${device} parameters 0`;
}

/**
 * Read whether a device's Device On parameter has an arrangement lane.
 * @param path - The device's path
 * @returns Its `automation_state`
 */
async function laneStateOf(path: string): Promise<unknown> {
  const read = await liveApi(ctx.client!, deviceOn(path), [
    { type: "get-property", property: "automation_state" },
  ]);

  return read.results[0];
}

describe("device and chain copies and arrangement automation", () => {
  let effect: string;
  let instrument: string;
  let chain: string;

  beforeAll(async () => {
    await setConfig({ liveApiEnabled: true });

    const client = ctx.client!;

    effect = await createTestDeviceAt(
      client,
      "Compressor",
      `t${await createMidiTrack(client)}`,
    );
    instrument = await createTestDeviceAt(
      client,
      "Operator",
      `t${await createMidiTrack(client)}`,
    );

    const inner = await createTestDeviceAt(
      client,
      "Compressor",
      `t${await createMidiTrack(client)}`,
    );
    const rack = await write("ppal-update-device", {
      path: inner,
      wrapInRack: true,
    });

    chain = `${rack.path}/c0`;

    const automated = [effect, instrument, `${chain}/d0`];

    await recordArrangementLanes(client, async (second) => {
      for (const path of automated) {
        await setProperty(client, deviceOn(path), "value", Number(second));
      }
    });
  }, 120_000);

  // The config resets before each test, which hides ppal-live-api again.
  beforeEach(async () => {
    await setConfig({ liveApiEnabled: true });
  });

  /**
   * Check a device copy says it has no automation, has none, and left the
   * original's alone.
   * @param source - The original's path
   * @param args - The duplicate call's args beyond the source
   */
  async function expectCopiedWithoutLane(
    source: string,
    args: Record<string, unknown> = {},
  ): Promise<void> {
    const copy = await write("ppal-duplicate", {
      type: "device",
      path: source,
      ...args,
    });

    expect(copy.detail).toBe(DEVICE_NOTE);
    expect(await laneStateOf(copy.path)).toBe(NO_LANE);
    // Without a lane here, the copy having none would prove nothing.
    expect(await laneStateOf(source)).toBe(LANE);
  }

  it("says so for an effect copied next to the original", async () => {
    await expectCopiedWithoutLane(effect);
  });

  it("says so for an effect copied to another track", async () => {
    const to = await createMidiTrack(ctx.client!);

    await expectCopiedWithoutLane(effect, { toPath: `t${to}/d+` });
  });

  it("says so for an instrument copied to another track", async () => {
    const to = await createMidiTrack(ctx.client!);

    await expectCopiedWithoutLane(instrument, { toPath: `t${to}/d+` });
  });

  it("says so for a chain copied into its own rack", async () => {
    const copy = await write("ppal-duplicate", { type: "chain", path: chain });

    expect(copy.detail).toBe(CHAIN_NOTE);
    expect(await laneStateOf(`${copy.path}/d0`)).toBe(NO_LANE);
    expect(await laneStateOf(`${chain}/d0`)).toBe(LANE);
  });
});
