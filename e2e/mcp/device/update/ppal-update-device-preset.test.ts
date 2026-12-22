// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

/**
 * E2E tests for ppal-update-device's `preset`, swapped onto a device through
 * the Producer Pal remote script. Presets
 * are picked from Drift's and Reverb's own lists at run time. The presets holding
 * Producer Pal are repo files, copied into the User Library for the suite.
 *
 * Uses: e2e-test-set
 * See: e2e/live-sets/specs/e2e-test-set-spec.md,
 * e2e/live-sets/specs/ppal-drum-pad-spec.md
 *
 * Run with: npm run e2e:mcp -- device/update/ppal-update-device-preset
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  callToolAndSettle,
  createTestDeviceAt,
  getToolErrorMessage,
  isToolError,
  parseToolResult,
  setupMcpTestContext,
  trackIndexFromPath,
} from "../../mcp-test-helpers";
import {
  type Preset,
  PPAL_CHAIN_PRESETS,
  REMOTE_SCRIPT_E2E,
  expectOnlyPpalRemoved,
  packDrumKitOrSkip,
  listPresets,
  presetEndingIn,
  presetName,
  readDevice,
  requireRemoteScript,
  type StagedPresets,
  stagePpalPresets,
  trackDeviceIds,
  wastedSpaceTransmissionOrSkip,
} from "../helpers/remote-script-test-helpers";
import { PPAL_TRACK } from "../../e2e-test-set.ts";
import {
  LIBRARY_NEEDS,
  skipTestBeforeLive,
} from "../../workflow/helpers/server-capability-test-helpers.ts";

describe.skipIf(!REMOTE_SCRIPT_E2E)("ppal-update-device — presets", () => {
  requireRemoteScript();

  const ctx = setupMcpTestContext();
  let adv: Preset;
  let adg: Preset;
  let reverb: Preset;
  let holdingPal: StagedPresets | undefined;

  beforeAll(async () => {
    holdingPal = await stagePpalPresets();

    const drift = await listPresets("instrument", "Drift");

    adv = presetEndingIn(drift, ".adv");
    adg = presetEndingIn(drift, ".adg");
    reverb = presetEndingIn(
      await listPresets("audio-effect", "Reverb"),
      ".adv",
    );
  });

  afterAll(() => {
    holdingPal?.remove();
  });

  /**
   * Call a tool.
   * @param name - The tool
   * @param args - Its args
   * @returns The raw result
   */
  async function call(
    name: string,
    args: Record<string, unknown>,
  ): Promise<unknown> {
    return callToolAndSettle(ctx.client!, name, args);
  }

  /**
   * A Drift on a fresh MIDI track.
   * @returns Its id and path
   */
  async function createDrift(): Promise<{ id: string; path: string }> {
    const track = parseToolResult<{ path: string }>(
      await call("ppal-create-track", { type: "midi" }),
    );

    return parseToolResult(
      await call("ppal-create-device", {
        deviceName: "Drift",
        path: `t${trackIndexFromPath(track.path)}/d0`,
      }),
    );
  }

  /**
   * An Instrument Rack on a fresh MIDI track, with a Drift in its first chain.
   * @returns The rack's path, and the Drift's id and path
   */
  async function createRackWithDrift(): Promise<{
    rack: string;
    drift: { id: string; path: string };
  }> {
    const track = parseToolResult<{ path: string }>(
      await call("ppal-create-track", { type: "midi" }),
    );
    const rack = await createTestDeviceAt(
      ctx.client!,
      "Instrument Rack",
      `t${trackIndexFromPath(track.path)}`,
    );
    const drift = parseToolResult<{ id: string; path: string }>(
      await call("ppal-create-device", {
        deviceName: "Drift",
        path: `${rack}/c0`,
      }),
    );

    return { rack, drift };
  }

  /**
   * Load one of Drift's own presets, and check the device is kept.
   * @param drift - The Drift's id and path
   */
  async function expectOwnPresetKeepsDevice(drift: {
    id: string;
    path: string;
  }): Promise<void> {
    const updated = parseToolResult<UpdateResult>(
      await call("ppal-update-device", {
        path: drift.path,
        preset: presetName(adv.name),
      }),
    );

    expect(updated).toStrictEqual({ id: drift.id, path: drift.path });
    expect((await readDevice(ctx.client!, drift.path)).name).toBe(
      presetName(adv.name),
    );
  }

  it("keeps the device for one of its own presets", async () => {
    const drift = await createDrift();

    await expectOwnPresetKeepsDevice(drift);
  });

  it("loads a preset onto each of several devices", async () => {
    const first = await createDrift();
    const second = await createDrift();
    const preset = presetName(adv.name);
    const updated = parseToolResult<UpdateResult[]>(
      await call("ppal-update-device", {
        path: `${first.path},${second.path}`,
        preset: `${preset},${preset}`,
      }),
    );

    expect(updated).toStrictEqual([
      { id: first.id, path: first.path },
      { id: second.id, path: second.path },
    ]);
    expect((await readDevice(ctx.client!, first.path)).name).toBe(preset);
    expect((await readDevice(ctx.client!, second.path)).name).toBe(preset);
  });

  it("puts a new device in place for a rack preset, and says so", async () => {
    const drift = await createDrift();
    const updated = parseToolResult<UpdateResult>(
      await call("ppal-update-device", {
        id: drift.id,
        preset: `Instruments/${adg.path}`,
      }),
    );
    const device = await readDevice(ctx.client!, drift.path);

    expect(updated.id).not.toBe(drift.id);
    expect(updated.detail).toContain("replaced the device");
    expect(device.id).toBe(updated.id);
    expect(device.type).toBe("instrument-rack");
  });

  it("loads a preset onto a device inside a rack chain", async () => {
    const { drift } = await createRackWithDrift();

    await expectOwnPresetKeepsDevice(drift);
  });

  it("skips a device in a rack that an earlier target replaced", async () => {
    // A Drift preset replaces the rack itself, taking the Drift inside it.
    // (A rack preset on the rack keeps the rack and its devices.)
    const { rack, drift } = await createRackWithDrift();
    const updated = parseToolResult<UpdateResult[]>(
      await call("ppal-update-device", {
        path: `${rack},${drift.path}`,
        preset: presetName(adv.name),
      }),
    );

    expect(updated[0]?.detail).toContain("replaced the device");
    expect(updated[1]).toStrictEqual({
      path: drift.path,
      ok: false,
      detail: expect.stringContaining("no longer exists"),
    });
  });

  it("swaps a Drum Rack for a pack's drum kit, by name", async ({ skip }) => {
    const kit = await packDrumKitOrSkip(ctx.client!, skip);
    const track = parseToolResult<{ path: string }>(
      await call("ppal-create-track", { type: "midi" }),
    );
    const rack = parseToolResult<{ id: string; path: string }>(
      await call("ppal-create-device", {
        deviceName: "Drum Rack",
        path: `t${trackIndexFromPath(track.path)}/d0`,
      }),
    );
    const updated = parseToolResult<UpdateResult>(
      await call("ppal-update-device", {
        path: rack.path,
        preset: presetName(kit.name),
      }),
    );
    const device = await readDevice(ctx.client!, rack.path);

    expect(updated.path).toBe(rack.path);
    expect(device.id).toBe(updated.id);
    expect(device.type).toBe("drum-rack");
  });

  // The Core Library's one "Beard Kit" is an Instrument Rack holding a Drum
  // Rack, which the browser doesn't list under Drum Rack.
  it("swaps a Drum Rack for a drum kit saved as an Instrument Rack, by name", async ({
    skip,
  }) => {
    await skipTestBeforeLive(ctx.client!, skip, "12.4", LIBRARY_NEEDS);

    const rack = await createOnFreshTrack("Drum Rack");
    const updated = parseToolResult<UpdateResult>(
      await call("ppal-update-device", { path: rack, preset: "Beard Kit" }),
    );
    const device = await readDevice(ctx.client!, rack);

    expect(updated.path).toBe(rack);
    expect(device.type).toBe("instrument-rack");
    expect(device.name).toBe("Beard Kit");
  });

  it("loads nothing for a preset of another kind", async () => {
    const drift = await createDrift();
    const result = await call("ppal-update-device", {
      path: drift.path,
      preset: `Audio Effects/${reverb.path}`,
    });

    expect(isToolError(result)).toBe(true);
    expect(getToolErrorMessage(result)).toContain(
      "is an audio effect, and the device is an instrument",
    );
    expect((await readDevice(ctx.client!, drift.path)).id).toBe(drift.id);
  });

  it("loads a preset file ppal-library found", async ({ skip }) => {
    await skipTestBeforeLive(ctx.client!, skip, "12.4", LIBRARY_NEEDS);
    const found = parseToolResult<{ items: Array<{ path: string }> }>(
      await call("ppal-library", {
        kind: "preset",
        query: presetName(adv.name),
      }),
    );
    const file = found.items.find(({ path }) => path.endsWith(adv.name));

    expect(file, `ppal-library found no ${adv.name}`).toBeDefined();

    const drift = await createDrift();

    await call("ppal-update-device", {
      path: drift.path,
      preset: file?.path,
    });

    expect((await readDevice(ctx.client!, drift.path)).name).toBe(
      presetName(adv.name),
    );
  });

  /**
   * A device of the given name on a fresh MIDI track.
   * @param deviceName - The device
   * @returns Its path
   */
  async function createOnFreshTrack(deviceName: string): Promise<string> {
    const track = parseToolResult<{ path: string }>(
      await call("ppal-create-track", { type: "midi" }),
    );

    return await createTestDeviceAt(
      ctx.client!,
      deviceName,
      `t${trackIndexFromPath(track.path)}`,
    );
  }

  // Shifter's browser presets include a "Transmission"; the Wasted Space pack
  // files another that the browser doesn't list.
  it("refuses a name filed under another device and elsewhere", async ({
    skip,
  }) => {
    const packFile = await wastedSpaceTransmissionOrSkip(ctx.client!, skip);
    const reverbPath = await createOnFreshTrack("Reverb");
    const result = await call("ppal-update-device", {
      path: reverbPath,
      preset: "Transmission",
    });

    expect(isToolError(result)).toBe(true);
    expect(getToolErrorMessage(result)).toContain(
      'preset "Transmission" matches',
    );
    expect(getToolErrorMessage(result)).toContain(packFile);
  });

  it("loads a Shifter's own preset when another device files the name too", async ({
    skip,
  }) => {
    await wastedSpaceTransmissionOrSkip(ctx.client!, skip);

    const shifterPath = await createOnFreshTrack("Shifter");

    await call("ppal-update-device", {
      path: shifterPath,
      preset: "Transmission",
    });

    expect((await readDevice(ctx.client!, shifterPath)).name).toBe(
      "Transmission",
    );
  });

  /**
   * Put a preset holding Producer Pal in place of a device, and check the new
   * rack took its place without Producer Pal, and the Set's own one is still
   * there.
   * @param old - The device's id and path
   * @param old.id - Its id
   * @param old.path - Its path
   * @param preset - The staged preset's path
   * @param kept - The native MIDI effects that were beside Producer Pal
   */
  async function expectReplacedWithoutPpal(
    old: { id: string; path: string },
    preset: string,
    kept: readonly string[],
  ): Promise<void> {
    const track = old.path.split("/")[0]!;
    // A new track can come with this machine's default devices, so compare
    // against what it holds rather than assuming it's empty.
    const before = await trackDeviceIds(ctx.client!, track);
    const palIds = await trackDeviceIds(ctx.client!, `t${PPAL_TRACK}`);

    const updated = parseToolResult<UpdateResult>(
      await call("ppal-update-device", { path: old.path, preset }),
    );

    expect(updated).toStrictEqual({
      id: expect.any(String),
      path: old.path,
      detail:
        "the preset replaced the device with a new one (new id); any " +
        "automation on the old device is gone; Producer Pal was removed from " +
        "the preset, since a Set can only have one",
    });

    expect(await trackDeviceIds(ctx.client!, track)).toStrictEqual(
      before.map((id) => (id === old.id ? updated.id : id)),
    );
    await expectOnlyPpalRemoved(ctx.client!, old.path, kept);
    expect(await trackDeviceIds(ctx.client!, `t${PPAL_TRACK}`)).toStrictEqual(
      palIds,
    );
  }

  it.each(PPAL_CHAIN_PRESETS)(
    "removes only Producer Pal from a preset holding it in $where",
    async ({ preset, kept }) => {
      const path = await createOnFreshTrack("Arpeggiator");
      const { id } = await readDevice(ctx.client!, path);

      await expectReplacedWithoutPpal({ id, path }, holdingPal![preset], kept);
    },
  );

  it("loads a preset holding Producer Pal without it, and one undo brings the old device back", async () => {
    const drift = await createDrift();

    await expectReplacedWithoutPpal(drift, holdingPal!.drumPad, []);
    await call("ppal-manage", { action: "undo" });

    expect(await readDevice(ctx.client!, drift.path)).toStrictEqual({
      id: drift.id,
      path: drift.path,
      type: "instrument: Drift",
    });
  });
});

interface UpdateResult {
  id: string;
  path: string;
  detail?: string;
}
