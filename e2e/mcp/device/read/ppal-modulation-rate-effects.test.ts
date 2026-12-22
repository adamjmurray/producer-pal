// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

/**
 * E2E tests for the mode-gated rate params of Auto Filter, Auto Pan-Tremolo and
 * Phaser-Flanger. Each has several rate params (Hz, ms, synced note value, count
 * of 16ths) and a mode that picks one, but Live leaves them all active. Our
 * `inactiveWhen` rules mark the others inactive. This runs every mode against
 * real Live, so a reordered enum or a renamed param fails here.
 *
 * See: dev/live-api/specialized-devices/README.md
 *
 * Run with: npm run e2e:mcp -- device/read/ppal-modulation-rate-effects
 */
import { describe, expect, it } from "vitest";
import {
  callToolAndSettle,
  createTestDevice,
  parseToolResult,
  setupMcpTestContext,
} from "../../mcp-test-helpers";
import { paramName } from "../helpers/param-name-test-helpers.ts";

const ctx = setupMcpTestContext({ once: true });

interface ReadDeviceResult {
  parameters?: Array<{ name: string; state?: string }>;
}

/**
 * Create an audio effect on a fresh audio track.
 * @param deviceName - The effect
 * @returns Its id
 */
async function createEffectOnNewTrack(deviceName: string): Promise<string> {
  const { path } = parseToolResult<{ path: string }>(
    await callToolAndSettle(ctx.client!, "ppal-create-track", {
      type: "audio",
    }),
  );

  return createTestDevice(ctx.client!, deviceName, path);
}

/**
 * Read a device's param values.
 * @param id - The device
 * @returns The read
 */
async function readValues(id: string): Promise<ReadDeviceResult> {
  return parseToolResult<ReadDeviceResult>(
    await ctx.client!.callTool({
      name: "ppal-read-device",
      arguments: { id, include: ["param-values"] },
    }),
  );
}

/**
 * Write params on a device and let Live settle.
 * @param id - The device
 * @param params - The params to write
 */
async function writeParams(
  id: string,
  params: Array<{ name: string; value: string }>,
): Promise<void> {
  await callToolAndSettle(ctx.client!, "ppal-update-device", { id, params });
}

describe("modulation-rate effects (inactiveWhen)", () => {
  /**
   * Assert that, of the mutually-exclusive `group`, only `active` has no `state`
   * and every other is marked inactive.
   * @param deviceName - the device, for its param names
   * @param device - read-device result (param-values)
   * @param group - the mutually-exclusive rate params
   * @param active - the one param expected active
   */
  function expectOnlyActive(
    deviceName: string,
    device: ReadDeviceResult,
    group: string[],
    active: string,
  ): void {
    for (const name of group) {
      const shown = paramName(deviceName, name);
      const entry = device.parameters?.find((p) => p.name === shown);

      expect(entry, `param "${name}" missing`).toBeDefined();
      expect(entry?.state, `param "${name}"`).toBe(
        name === active ? undefined : "inactive",
      );
    }
  }

  /** Set a controller param and read the device's param values. */
  async function setModeAndRead(
    id: string,
    controller: string,
    mode: string,
  ): Promise<ReadDeviceResult> {
    await writeParams(id, [{ name: controller, value: mode }]);

    return readValues(id);
  }

  // Both name the 16th mode differently, but share the rate params.
  it.each([
    ["Auto Filter", "Sixteenth"],
    ["Auto Pan-Tremolo", "16th"],
  ])(
    "%s: LFO Mode gates LFO Freq/Time/Synced/16th",
    async (name, sixteenth) => {
      const id = await createEffectOnNewTrack(name);
      const group = ["LFO Freq", "LFO Time", "LFO Synced", "LFO 16th"];
      const cases: Array<[string, string]> = [
        ["Rate", "LFO Freq"],
        ["Time", "LFO Time"],
        ["Synced", "LFO Synced"],
        ["Triplet", "LFO Synced"],
        ["Dotted", "LFO Synced"],
        [sixteenth, "LFO 16th"],
      ];

      for (const [mode, active] of cases) {
        const device = await setModeAndRead(
          id,
          paramName(name, "LFO Mode"),
          mode,
        );

        expectOnlyActive(name, device, group, active);
      }
    },
  );

  it("Phaser-Flanger: each LFO Sync toggle gates its Hz vs synced rate", async () => {
    const id = await createEffectOnNewTrack("Phaser-Flanger");

    // Opposite toggles on the two independent sections prove they don't
    // interfere: Off → Hz freq active, On → synced rate active.
    await writeParams(id, [
      { name: paramName("Phaser-Flanger", "LFO 1 Sync"), value: "Off" },
      { name: paramName("Phaser-Flanger", "LFO 2 Sync"), value: "On" },
    ]);

    const offOn = await readValues(id);

    expectOnlyActive(
      "Phaser-Flanger",
      offOn,
      ["LFO 1 Freq", "LFO 1 Synced"],
      "LFO 1 Freq",
    );
    expectOnlyActive(
      "Phaser-Flanger",
      offOn,
      ["LFO 2 Freq", "LFO 2 Synced"],
      "LFO 2 Synced",
    );

    await writeParams(id, [
      { name: paramName("Phaser-Flanger", "LFO 1 Sync"), value: "On" },
      { name: paramName("Phaser-Flanger", "LFO 2 Sync"), value: "Off" },
    ]);

    const onOff = await readValues(id);

    expectOnlyActive(
      "Phaser-Flanger",
      onOff,
      ["LFO 1 Freq", "LFO 1 Synced"],
      "LFO 1 Synced",
    );
    expectOnlyActive(
      "Phaser-Flanger",
      onOff,
      ["LFO 2 Freq", "LFO 2 Synced"],
      "LFO 2 Freq",
    );
  });
});
