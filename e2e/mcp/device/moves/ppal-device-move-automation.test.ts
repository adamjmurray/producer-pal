// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

/**
 * E2E tests for the automation a device loses when update-device moves it to
 * another track or wraps it in a rack, and that a copy made by duplicate comes
 * without. Live says nothing, so the entry does.
 *
 * Each test makes its own MIDI tracks, so they share one Live session.
 *
 * Run with: npm run e2e:mcp -- device/moves/ppal-device-move-automation
 */
import { describe, expect, it } from "vitest";
import {
  createMidiTrack,
  createTestDeviceAt,
  setupMcpTestContext,
  sleep,
} from "../../mcp-test-helpers.ts";
import {
  ENVELOPE_WRITE_NEEDS,
  skipBeforeLive,
} from "../../workflow/helpers/server-capability-test-helpers.ts";
import { envelopeClipTools } from "../../clip/read/live-13/envelope-clip-tools.ts";
import { createClipInSlot } from "../../clip/helpers/ppal-clip-transforms-test-helpers.ts";
import {
  REMOTE_SCRIPT_E2E,
  requireRemoteScript,
} from "../helpers/remote-script-test-helpers.ts";

/** A device, the clip that automates one of its params, and their track. */
interface Automated {
  device: string;
  clip: string;
  track: number;
}

interface Entry {
  id: string;
  path: string;
  type?: string;
  deviceCount?: number;
  detail?: string;
}

describe.skipIf(!REMOTE_SCRIPT_E2E)("device moves and automation", () => {
  requireRemoteScript();

  const ctx = setupMcpTestContext({ once: true });
  const { call } = envelopeClipTools(ctx);

  skipBeforeLive(ctx, "12.4", ENVELOPE_WRITE_NEEDS);

  /**
   * Make a device on a new MIDI track, and a session clip there that automates
   * one of its params.
   * @param deviceName - The device
   * @param param - The param's name; its raw range is 0 to 1
   * @returns Where they are
   */
  async function automatedDevice(
    deviceName: string,
    param: string,
  ): Promise<Automated> {
    const track = await createMidiTrack(ctx.client!);
    const device = await createTestDeviceAt(
      ctx.client!,
      deviceName,
      `t${track}`,
    );
    const clip = await createClipInSlot(ctx, `t${track}/s0`, {
      notes: "C3 1|1",
      length: "1bar",
    });

    await call("ppal-update-clip", {
      id: clip,
      envelopes: `${device}/${param}: 1|1 0.2 / 1|3 0.6`,
    });
    await sleep(100);

    // Else a test that finds none afterwards would prove nothing.
    expect(await envelopesOf(clip)).toHaveLength(1);

    return { device, clip, track };
  }

  /**
   * Read a clip's envelopes.
   * @param id - The clip
   * @returns The envelopes
   */
  async function envelopesOf(id: string): Promise<unknown[]> {
    const { envelopes } = await call<{ envelopes: unknown[] }>(
      "ppal-read-clip",
      { id, include: ["envelopes"] },
    );

    return envelopes;
  }

  /**
   * Update a device and let Live settle.
   * @param args - The update-device args
   * @returns Its result entry
   */
  async function update(args: Record<string, unknown>): Promise<Entry> {
    const entry = await call<Entry>("ppal-update-device", args);

    await sleep(150);

    return entry;
  }

  it("says a wrapped instrument's automation is gone, and it is", async () => {
    const { device, clip } = await automatedDevice("Operator", "Filter Freq");
    const rack = await update({ path: device, wrapInRack: true });

    expect(rack).toStrictEqual({
      id: expect.any(String) as string,
      path: device,
      type: "instrument-rack",
      deviceCount: 1,
      detail: "any automation on the instrument is gone",
    });
    expect(await envelopesOf(clip)).toStrictEqual([]);
  });

  it("says a device moved to another track lost its automation, and it did", async () => {
    const { device, clip } = await automatedDevice("Auto Filter", "Frequency");
    const to = await createMidiTrack(ctx.client!);
    const moved = await update({ path: device, toPath: `t${to}/d+` });

    expect(moved.path).toMatch(new RegExp(`^t${to}/d\\d+$`));
    expect(moved.detail).toBe("any automation on the device is gone");
    expect(await envelopesOf(clip)).toStrictEqual([]);
  });

  it("says nothing of a move within the track, which keeps it", async () => {
    const { device, clip, track } = await automatedDevice(
      "Auto Filter",
      "Frequency",
    );

    await createTestDeviceAt(ctx.client!, "Reverb", `t${track}`);

    const moved = await update({ path: device, toPath: `t${track}/d+` });

    expect(moved.path).not.toBe(device);
    expect(moved).not.toHaveProperty("detail");
    expect(await envelopesOf(clip)).toHaveLength(1);
  });

  it("says a copy beside the original has no automation, and it hasn't", async () => {
    const { device, clip } = await automatedDevice("Auto Filter", "Frequency");
    const copy = await call<Entry>("ppal-duplicate", {
      type: "device",
      path: device,
    });

    await sleep(150);

    expect(copy.detail).toBe("any automation on the device wasn't copied");
    // The original's own, and none for the copy.
    expect(await envelopesOf(clip)).toHaveLength(1);
  });

  // These two go into a rack chain without leaving the track. The entry says
  // nothing, so the automation has to be there still.
  it("says nothing of an effect wrapped on its own track, which keeps it", async () => {
    const { device, clip } = await automatedDevice("Auto Filter", "Frequency");
    const rack = await update({ path: device, wrapInRack: true });

    expect(rack.deviceCount).toBe(1);
    expect(rack).not.toHaveProperty("detail");
    expect(await envelopesOf(clip)).toHaveLength(1);
  });

  it("says nothing of a move into a chain on its own track, which keeps it", async () => {
    const { device, clip, track } = await automatedDevice(
      "Auto Filter",
      "Frequency",
    );
    const reverb = await createTestDeviceAt(ctx.client!, "Reverb", `t${track}`);
    const rack = await update({ path: reverb, wrapInRack: true });
    const moved = await update({ path: device, toPath: `${rack.path}/c0/d+` });

    expect(moved.path).toContain("/c0/d");
    expect(moved).not.toHaveProperty("detail");
    expect(await envelopesOf(clip)).toHaveLength(1);
  });
});
