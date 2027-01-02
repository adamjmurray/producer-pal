// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

/**
 * E2E tests for params sent beside a Simpler's `voices`. Writing `voices` makes
 * Live undo the param written just before it, about half the time and after the
 * call has answered. So each case runs several rounds, each with new values,
 * and reads back in a call of its own.
 *
 * Each test makes its own devices, so nothing depends on what the Set holds.
 *
 * Run with: npm run e2e:mcp -- device/update/params/ppal-simpler-voices-order
 */
import { describe, expect, it } from "vitest";
import {
  createMidiTrack,
  createTestDevice,
  parseToolResult,
  setupMcpTestContext,
  sleep,
} from "../../../mcp-test-helpers.ts";
import { readParam } from "../../helpers/device-param-test-helpers.ts";

/** A different `voices` for each round. */
const VOICES = [2, 8, 3, 10, 4, 12, 5, 16];

const ctx = setupMcpTestContext({ once: true });

/** What each round asked for, or read back, in order. */
interface Rounds {
  params: number[];
  voices: number[];
}

/**
 * Make a Simpler on a new MIDI track.
 * @returns Its id
 */
async function createSimpler(): Promise<string> {
  const track = await createMidiTrack(ctx.client!);

  return await createTestDevice(ctx.client!, "Simpler", `t${track}`);
}

/**
 * Send one device-tool call and let Live settle.
 * @param tool - The tool to call
 * @param args - Its arguments
 * @returns The id of the device it wrote
 */
async function write(
  tool: string,
  args: Record<string, unknown>,
): Promise<string> {
  const { id } = parseToolResult<{ id: string }>(
    await ctx.client!.callTool({ name: tool, arguments: args }),
  );

  await sleep(150);

  return id;
}

/**
 * Run every round and compare what was asked with what Live then holds.
 * @param name - The param read back beside `voices`
 * @param round - Writes one round's `voices`, and says which device to read and
 *   what the param should hold
 */
async function expectAllKept(
  name: string,
  round: (
    voices: number,
    index: number,
  ) => Promise<{ id: string; value: number }>,
): Promise<void> {
  const asked: Rounds = { params: [], voices: [] };
  const kept: Rounds = { params: [], voices: [] };

  for (const [index, voices] of VOICES.entries()) {
    const { id, value } = await round(voices, index);

    asked.params.push(value);
    asked.voices.push(voices);
    kept.params.push(
      Math.round(Number((await readParam(ctx.client!, id, name)).value)),
    );
    kept.voices.push(
      Number((await readParam(ctx.client!, id, "voices")).value),
    );
  }

  expect(kept).toStrictEqual(asked);
}

describe("params sent before a Simpler's voices", () => {
  it.each([
    { name: "Volume", valueAt: (index: number) => -3 - index },
    { name: "Transpose", valueAt: (index: number) => 3 + index },
  ])("keeps $name in one update-device call", async ({ name, valueAt }) => {
    const id = await createSimpler();

    await expectAllKept(name, async (voices, index) => {
      const value = valueAt(index);

      await write("ppal-update-device", {
        id,
        params: [
          { name, value },
          { name: "voices", value: voices },
        ],
      });

      return { id, value };
    });
  });

  it("keeps a param copyParamsFrom copied beside a named voices", async () => {
    const source = await createSimpler();
    const target = await createSimpler();

    await expectAllKept("Volume", async (voices, index) => {
      const value = -3 - index;

      // Volume is the only param that differs, so it is the last one copied.
      await write("ppal-update-device", {
        id: source,
        params: [{ name: "Volume", value }],
      });
      await write("ppal-update-device", {
        id: target,
        copyParamsFrom: source,
        params: [{ name: "voices", value: voices }],
      });

      return { id: target, value };
    });
  });

  it("keeps a param create-device was given", async () => {
    await expectAllKept("Volume", async (voices, index) => {
      const value = -3 - index;
      const track = await createMidiTrack(ctx.client!);
      const id = await write("ppal-create-device", {
        deviceName: "Simpler",
        path: `t${track}/d+`,
        params: [
          { name: "Volume", value },
          { name: "voices", value: voices },
        ],
      });

      return { id, value };
    });
  });
});
