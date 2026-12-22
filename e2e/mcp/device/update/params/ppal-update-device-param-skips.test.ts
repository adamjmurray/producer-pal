// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

/**
 * E2E tests for a param write that lands nowhere: it keeps its slot in `params`
 * as `ok: false` with a reason, and warns nowhere. When no param landed and the
 * call asked nothing else, the call fails with each reason instead. The
 * `actions` arg answers the same way, one entry per action sent.
 *
 * These need a real Live: what a stock param does with a value a mock was told
 * to expect proves nothing.
 *
 * An ambiguous name has its own file (device/params/ppal-device-duplicate-param-name),
 * and a quantized param's options are covered by ppal-update-device-param-plausible-values.
 *
 * Run with: npm run e2e:mcp -- device/update/params/ppal-update-device-param-skips
 */
import { describe, expect, it } from "vitest";
import {
  createGlueCompressor,
  expectParamRefused,
  writeParam,
} from "../../helpers/update-device-param-test-helpers";
import {
  createMidiTrack,
  createTestDevice,
  parseToolResultWithWarnings,
  SAMPLE_FILE,
  setupMcpTestContext,
  sleep,
} from "../../../mcp-test-helpers";
import { paramName } from "../../helpers/param-name-test-helpers.ts";

const ctx = setupMcpTestContext();

describe("ppal-update-device on a param that lands nowhere", () => {
  it("reports a name that reached no parameter", async () => {
    const deviceId = await createGlueCompressor(ctx.client!);
    const written = await writeParam(ctx.client!, deviceId, "Nope", "1");

    // The device path carries its index, which varies per machine, so match the
    // shape rather than the text.
    expectParamRefused(written, "Nope", "not found on t0/d");
  });

  it("reports a value it could not read as a number", async () => {
    const deviceId = await createGlueCompressor(ctx.client!);
    const written = await writeParam(
      ctx.client!,
      deviceId,
      "Threshold",
      "loud",
    );

    expectParamRefused(
      written,
      "Threshold",
      'could not interpret "loud" as a value',
    );
  });

  // The two channels used to disagree: the written param came back in `params`
  // and the other one only in a warning, so a caller pairing the list against
  // its own request came up a name short.
  it("reports both params when only one of them lands", async () => {
    const deviceId = await createGlueCompressor(ctx.client!);
    const { data, warnings } = parseToolResultWithWarnings<{
      params?: Array<{
        id?: string;
        name: string;
        value?: number | string;
        ok?: boolean;
        detail?: string;
      }>;
    }>(
      await ctx.client!.callTool({
        name: "ppal-update-device",
        arguments: {
          id: deviceId,
          params: [
            { name: "Threshold", value: "-18 dB" },
            { name: "Nope", value: "1" },
          ],
        },
      }),
    );

    await sleep(100);

    expect(data.params).toStrictEqual([
      { id: expect.any(String), name: "Threshold", value: -18 },
      {
        name: "Nope",
        ok: false,
        detail: expect.stringContaining("not found on t0/d"),
      },
    ]);
    expect(warnings).toStrictEqual([]);
  });
});

// A specialized pseudo-param is a device property, not a DeviceParameter, so a
// refusal takes its own path to the same entry. EQ Eight carries both shapes a
// device spec checks most; an integer range is covered by
// ppal-specialized-devices' pitchBendRange.
describe("ppal-update-device on a pseudo-param the device refused", () => {
  it("reports an enum label the device has no option for", async () => {
    const deviceId = await createTestDevice(ctx.client!, "EQ Eight", "t0");
    const written = await writeParam(
      ctx.client!,
      deviceId,
      "globalMode",
      "quad",
    );

    expectParamRefused(written, "globalMode", "is not a valid globalMode");
  });

  it("reports a boolean it could not read as true or false", async () => {
    const deviceId = await createTestDevice(ctx.client!, "EQ Eight", "t0");
    const written = await writeParam(
      ctx.client!,
      deviceId,
      "oversample",
      "sometimes",
    );

    expectParamRefused(written, "oversample", "expected true/false");
  });
});

/** One entry of the `actions` an update-device result reports. */
interface ActionEntry {
  action: string;
  ok?: false;
  detail?: string;
}

/** Create an instrument on a fresh MIDI track; returns the device id. */
async function createInstrument(deviceName: string): Promise<string> {
  const trackIndex = await createMidiTrack(ctx.client!);

  return createTestDevice(ctx.client!, deviceName, `t${trackIndex}`);
}

/** Send actions to a device and return the entries they answered with. */
async function sendActions(
  id: string,
  actions: string[],
): Promise<{ entries: ActionEntry[] | undefined; warnings: string[] }> {
  const { data, warnings } = parseToolResultWithWarnings<{
    actions?: ActionEntry[];
  }>(
    await ctx.client!.callTool({
      name: "ppal-update-device",
      arguments: { id, actions },
    }),
  );

  await sleep(100);

  return { entries: data.actions, warnings };
}

describe("ppal-update-device actions", () => {
  const FILTER_FREQ = paramName("Wavetable", "Flt 1 Freq");

  it("answers per action sent: one that ran, a no-op, bad args, unknown", async () => {
    const id = await createInstrument("Wavetable");

    const { entries, warnings } = await sendActions(id, [
      `addModulationTarget('${FILTER_FREQ}')`,
      `addModulationTarget('${FILTER_FREQ}')`,
      `setModulation('${FILTER_FREQ}','LFO 1')`,
      "reverse",
    ]);

    // The same action twice: the last one runs and the first is skipped
    // unwritten, with no `ok`. Only the last two are refusals.
    expect(entries).toStrictEqual([
      {
        action: `addModulationTarget('${FILTER_FREQ}')`,
        detail: "named again later in this call",
      },
      { action: `addModulationTarget('${FILTER_FREQ}')` },
      {
        action: `setModulation('${FILTER_FREQ}','LFO 1')`,
        ok: false,
        detail: "requires 3 arguments (target, source, amount)",
      },
      {
        action: "reverse",
        ok: false,
        detail: "unknown action for this device",
      },
    ]);
    expect(warnings).toStrictEqual([]);

    // Adding it again has nothing left to do: a normal entry with a reason.
    const again = await sendActions(id, [
      `addModulationTarget('${FILTER_FREQ}')`,
    ]);

    expect(again.entries).toStrictEqual([
      {
        action: `addModulationTarget('${FILTER_FREQ}')`,
        detail: `parameter "${FILTER_FREQ}" is already in the modulation matrix`,
      },
    ]);
  });

  it("reports a sample edit that ran beside one with a bad argument", async () => {
    const id = await createInstrument("Simpler");

    await ctx.client!.callTool({
      name: "ppal-update-device",
      arguments: { id, params: [{ name: "sample", value: SAMPLE_FILE }] },
    });
    await sleep(100);

    const { entries, warnings } = await sendActions(id, [
      "reverse",
      "warpAs(soon)",
    ]);

    expect(entries).toStrictEqual([
      { action: "reverse" },
      {
        action: "warpAs(soon)",
        ok: false,
        detail: "requires a numeric beats argument",
      },
    ]);
    expect(warnings).toStrictEqual([]);
  });
});
