// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

/**
 * E2E tests for writing display values to non-linear device parameters.
 *
 * These need a real Live: the whole question is whether the raw value we search
 * for renders as the display value the user asked for, and only Live's own
 * str_for_value knows that. Mocks can model a curve, not the one Live uses.
 *
 * Run with: npm run e2e:mcp -- device/update/ppal-update-device-display-values
 */
import { describe, expect, it } from "vitest";
import {
  createTestDevice,
  parseToolResult,
  parseToolResultWithWarnings,
  setConfig,
  setupMcpTestContext,
  sleep,
} from "../../mcp-test-helpers";
import {
  callForParams,
  readParam,
  readRawParam,
} from "../helpers/device-param-test-helpers.ts";
import { paramName } from "../helpers/param-name-test-helpers.ts";

const ctx = setupMcpTestContext();

const OUTPUT = paramName("Utility", "Output");

describe("ppal-update-device display values", () => {
  it("writes every 0.1 dB step of Utility's Output exactly", async () => {
    const deviceId = await createTestDevice(ctx.client!, "Utility", "t0");

    // Every one of these read back a step low before the search rounded to the
    // nearest reachable step and aimed at the middle of it.
    for (const target of [-1.2, -0.9, -1.1, -2.3, -4.7, 0]) {
      expect(await writeThenRead(deviceId, OUTPUT, target)).toBe(target);
    }
  });

  it("reaches a Saturator Drive step the search used to skip", async () => {
    const deviceId = await createSaturator();

    // 2.3 dB was unreachable at any requested value: the search converged into
    // the 2.2 or 2.4 bucket and nothing in between could be asked for.
    for (const target of [2.2, 2.3, 2.4]) {
      expect(await writeThenRead(deviceId, "Drive", target)).toBe(target);
    }
  });

  it("lands a between-steps Drive request on the nearer step", async () => {
    const deviceId = await createSaturator();

    // Live shows Drive in 0.1 dB steps, so 2.04 and 2.06 have no step of their
    // own. Each goes to the closer neighbor rather than always down.
    expect(await writeThenRead(deviceId, "Drive", 2.04)).toBe(2);
    expect(await writeThenRead(deviceId, "Drive", 2.06)).toBe(2.1);
  });

  it("reports the value a unit-carrying write landed on", async () => {
    const deviceId = await createTestDevice(ctx.client!, "Utility", "t0");
    const written = parseToolResult<UpdateDeviceResult>(
      await ctx.client!.callTool({
        name: "ppal-update-device",
        arguments: {
          id: deviceId,
          params: [{ name: OUTPUT, value: "-1.2 dB" }],
        },
      }),
    );

    await sleep(100);

    // "-1.2 dB" is a display value, not a number to compare a read-back with,
    // so the entry reports what the param reads now either way.
    expect(written.params).toStrictEqual([
      { id: expect.any(String), name: OUTPUT, value: -1.2 },
    ]);
    expect((await readParam(ctx.client!, deviceId, OUTPUT)).value).toBe(-1.2);
  });

  it("writes a display value through create-device too", async () => {
    // create-device and update-device share the write path, and the bug report
    // reached it through create-device.
    const created = parseToolResult<CreateDeviceResult>(
      await ctx.client!.callTool({
        name: "ppal-create-device",
        arguments: {
          deviceName: "Utility",
          path: "t0",
          params: [{ name: OUTPUT, value: "-1.2" }],
        },
      }),
    );

    await sleep(100);

    // The param took the value asked for, so the entry only names it — the
    // read is what proves the write landed.
    expect(created.params).toStrictEqual([
      { id: expect.any(String), name: OUTPUT },
    ]);
    expect((await readParam(ctx.client!, created.id, OUTPUT)).value).toBe(-1.2);
  });
});

describe("ppal-update-device at the ends of a param's range", () => {
  // Glue Compressor's Release displays seconds up to 1.2 and then the word "A"
  // (Auto). The search trims that end off the numbers, so the word is only
  // reachable by name.
  it("writes the word at the end of the range by naming it", async () => {
    const deviceId = await glueCompressor();

    expect(await writeThenRead(deviceId, "Release", "A")).toBe("A");
    // And back to a number, so naming the word doesn't strand the param there.
    expect(await writeThenRead(deviceId, "Release", 0.6)).toBe(0.6);
  });

  it("clamps a target past the range and says so in the param's units", async () => {
    const deviceId = await glueCompressor();
    const { data, warnings } = parseToolResultWithWarnings<UpdateDeviceResult>(
      await ctx.client!.callTool({
        name: "ppal-update-device",
        arguments: {
          id: deviceId,
          params: [{ name: "Release", value: "9999" }],
        },
      }),
    );

    await sleep(100);

    // Live drops an out-of-range write instead of clamping it, so an unclamped
    // 9999 would leave the param untouched and still report success. The value
    // landed, so the entry reports it — with the reason it isn't the one asked
    // for, and no warning.
    expect(data.params).toStrictEqual([
      {
        id: expect.any(String),
        name: "Release",
        value: 1.2,
        detail:
          'only goes from 0.1 to 1.2 (or "A"), so 9999 was set to the nearest valid value',
      },
    ]);
    expect(warnings).toStrictEqual([]);
  });
});

describe("ppal-update-device -inf", () => {
  it.each(["-inf", "-inf dB"])(
    "writes %s to Utility's Output as its raw minimum",
    async (value) => {
      // The default e2e tools leave out ppal-live-api, which reads the raw value.
      await setConfig({ liveApiEnabled: true });

      const deviceId = await createTestDevice(ctx.client!, "Utility", "t0");
      const { entries } = await callForParams(
        ctx.client!,
        "ppal-update-device",
        { id: deviceId, params: [{ name: OUTPUT, value }] },
      );

      await sleep(100);

      const paramId = String(entries[0]?.id);
      const raw = await readRawParam(ctx.client!, paramId);

      expect(raw.value).toBe(raw.min);
      // The entry reports what a read shows.
      expect(entries[0]?.value).toBe(
        (await readParam(ctx.client!, deviceId, OUTPUT)).value,
      );
    },
  );
});

/**
 * Create a Glue Compressor on the first track.
 * @returns The new device's id
 */
function glueCompressor(): Promise<string> {
  return createTestDevice(ctx.client!, "Glue Compressor", "t0");
}

/**
 * Create a Saturator set to the hard-clipping mode from the bug report.
 * @returns The new device's id
 */
async function createSaturator(): Promise<string> {
  const deviceId = await createTestDevice(ctx.client!, "Saturator", "t0");

  await ctx.client!.callTool({
    name: "ppal-update-device",
    arguments: {
      id: deviceId,
      params: [
        { name: "Type", value: "Digital Clip" },
        { name: "Post Clip Mode", value: "Hard Clip" },
        { name: "Color On", value: "Off" },
      ],
    },
  });
  await sleep(100);

  return deviceId;
}

/**
 * Write a display value to a parameter and read back what Live shows. The write
 * reports a value only when Live kept a different one, so this also holds the
 * two in step — a caller trusting the write response must never need a read to
 * correct it.
 * @param deviceId - Device holding the parameter
 * @param name - Parameter to write
 * @param value - Display value to request
 * @returns The parameter's value after the write
 */
async function writeThenRead(
  deviceId: string,
  name: string,
  value: number | string,
): Promise<number | string | undefined> {
  const written = parseToolResult<UpdateDeviceResult>(
    await ctx.client!.callTool({
      name: "ppal-update-device",
      arguments: {
        id: deviceId,
        params: [{ name, value: `${value}` }],
      },
    }),
  );

  await sleep(100);

  const result = parseToolResult<ReadDeviceResult>(
    await ctx.client!.callTool({
      name: "ppal-read-device",
      arguments: {
        id: deviceId,
        include: ["param-values"],
        paramSearch: name,
      },
    }),
  );

  const readValue = result.parameters?.find((p) => p.name === name)?.value;
  const [entry] = written.params ?? [];

  expect(entry?.id).toStrictEqual(expect.any(String));
  expect(entry?.name).toBe(name);

  if (entry?.value == null) {
    // Silence means the param took the number asked for.
    expect(readValue).toBe(value);
  } else {
    expect(entry.value).toBe(readValue);
  }

  return readValue;
}

interface ReadDeviceResult {
  parameters?: Array<{ name: string; value?: number | string }>;
}

interface UpdateDeviceResult {
  params?: Array<{
    id: string;
    name: string;
    value?: number | string;
    detail?: string;
  }>;
}

interface CreateDeviceResult {
  id: string;
  params?: Array<{ id: string; name: string; value?: number | string }>;
}
