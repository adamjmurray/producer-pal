// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

/**
 * E2E tests for params whose label carries more than a plain number: ratios
 * ("1 : 2.00") and sync ladders ("1 / 16", "8".."1/64").
 *
 * These all used to report a range of 1..1, and a write of the only value the
 * read advertised moved the param somewhere else and reported success. Which
 * shape Live prints is Live's own answer, so a mock can only assert what we
 * already believed — the labels here come from real Live.
 *
 * See dev/live-api/device-param-labels.md.
 *
 * Run with: npm run e2e:mcp -- device/params/ppal-device-ratio-and-sync-params
 */
import { describe, expect, it } from "vitest";
import { createTestDevice, setupMcpTestContext } from "../../mcp-test-helpers";
import { readParam } from "../helpers/device-param-test-helpers.ts";
import { paramName } from "../helpers/param-name-test-helpers.ts";

const ctx = setupMcpTestContext();

/**
 * Write one parameter and read back what it landed on.
 * @param deviceId - Device to write
 * @param name - Parameter name
 * @param value - Value to write, in the param's display units
 * @returns The parameter's value after the write
 */
async function writeParam(
  deviceId: string,
  name: string,
  value: string,
): Promise<number | string | undefined> {
  await ctx.client!.callTool({
    name: "ppal-update-device",
    arguments: { id: deviceId, params: [{ name, value }] },
  });

  return (await readParam(ctx.client!, deviceId, name)).value;
}

describe("a param whose label is a ratio", () => {
  it("reads the side of the ratio that varies, not the constant 1", async () => {
    const deviceId = await createTestDevice(ctx.client!, "Compressor", "t2");

    // Expansion Ratio reads "1 : 1.00" to "1 : 2.00". Reading the leading
    // number off both ends would report 1..1 and leave a write nothing to
    // aim at.
    expect(
      await readParam(ctx.client!, deviceId, "Expansion Ratio"),
    ).toStrictEqual(expect.objectContaining({ min: 1, max: 2 }));
  });

  it("lands a write on the value asked for", async () => {
    const deviceId = await createTestDevice(ctx.client!, "Compressor", "t2");

    expect(await writeParam(deviceId, "Expansion Ratio", "1.5")).toBe(1.5);
  });

  it("reads a ratio that counts down as the raw value rises", async () => {
    const deviceId = await createTestDevice(
      ctx.client!,
      "Multiband Dynamics",
      "t2",
    );

    // "1 : Inf" at the bottom down to "1 : 0.50" at the top, so max < min.
    expect(
      await readParam(ctx.client!, deviceId, "Above Ratio (Low)"),
    ).toStrictEqual(
      expect.objectContaining({ max: 0.5, alsoAccepts: "1 : Inf" }),
    );
  });

  it("lands a write on a descending ratio", async () => {
    const deviceId = await createTestDevice(
      ctx.client!,
      "Multiband Dynamics",
      "t2",
    );

    expect(await writeParam(deviceId, "Above Ratio (Low)", "2")).toBe(2);
  });
});

describe("a param whose label is a sync division", () => {
  const LFO_SYNCED = paramName("Auto Filter", "LFO Synced");

  it("reads a spaced fraction as a division, not a number line", async () => {
    const deviceId = await createTestDevice(ctx.client!, "Auto Filter", "t2");
    const param = await readParam(ctx.client!, deviceId, "LFO S&H");

    // Live spaces this one "1 / 16" and Auto Filter's own LFO Rate "1/16".
    expect(param.options).toContain("1 / 16");
    expect(param).toStrictEqual(
      expect.not.objectContaining({ min: expect.anything() }),
    );
  });

  it("takes a fraction written without the spaces Live prints", async () => {
    const deviceId = await createTestDevice(ctx.client!, "Auto Filter", "t2");

    expect(await writeParam(deviceId, "LFO S&H", "1/32")).toBe("1 / 32");
  });

  it("reads a ladder that only turns into fractions at its far end", async () => {
    const deviceId = await createTestDevice(ctx.client!, "Auto Filter", "t2");
    const param = await readParam(ctx.client!, deviceId, LFO_SYNCED);

    // Bar counts at the bottom, fractions at the top. The current value and
    // the minimum are both bare numbers, so only the max end names a fraction.
    expect(param.options?.at(0)).toBe("8");
    expect(param.options?.at(-1)).toBe("1/64");
  });

  it("reaches a rung in the middle of the ladder", async () => {
    const deviceId = await createTestDevice(ctx.client!, "Auto Filter", "t2");

    expect(await writeParam(deviceId, LFO_SYNCED, "1/4")).toBe("1/4");
    expect(await writeParam(deviceId, LFO_SYNCED, "4")).toBe("4");
  });
});
