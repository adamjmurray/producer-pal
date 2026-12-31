// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

/**
 * E2E tests for undoing a device conversion or a settings copy: a call that
 * only converts is one undo step, and one that also changes something else is
 * two, the conversion first.
 *
 * Each test undoes only its own changes, so they share one Live session.
 *
 * Uses: e2e-test-set (t0 is a Drum Rack, t3 "Lead" has devices and clips)
 *
 * Run with: npm run e2e:mcp -- control/undo/ppal-undo-conversions
 */
import { describe, expect, it } from "vitest";
import {
  callToolAndSettle,
  createMidiTrack,
  createTestDeviceAt,
  DRUM_LOOP_FILE,
  parseToolResult,
  readIdAtPath,
  setupMcpTestContext,
  sleep,
} from "../../mcp-test-helpers.ts";
import { LIVE_12_3 } from "../../e2e-test-set.ts";
import { readParam } from "../../device/helpers/device-param-test-helpers.ts";
import { paramName } from "../../device/helpers/param-name-test-helpers.ts";
import {
  END_LANDS_MS,
  REMOTE_SCRIPT_E2E,
  requireRemoteScript,
} from "../../device/helpers/remote-script-test-helpers.ts";
import { readTrackCount } from "../../device/helpers/track-count-test-helpers.ts";

const LEAD = "t3";
/** Long enough for Live to settle a routing it changed. */
const SETTLE_MS = 300;

interface DeviceRead {
  id: string;
  type: string;
}

interface InputRead {
  inputRoutingType?: { name: string };
  inputRoutingChannel?: { name: string };
}

describe.skipIf(!REMOTE_SCRIPT_E2E)("undo of a conversion", () => {
  requireRemoteScript();

  const ctx = setupMcpTestContext({ once: true });

  const call = async <T>(name: string, args: object): Promise<T> =>
    parseToolResult<T>(await callToolAndSettle(ctx.client!, name, { ...args }));

  /** Undo once, after the last call's undo step has closed. */
  async function undo(): Promise<void> {
    await sleep(END_LANDS_MS);
    await call("ppal-manage", { action: "undo" });
  }

  const trackCount = (): Promise<number> => readTrackCount(ctx.client!);
  const readDevice = (path: string): Promise<DeviceRead> =>
    call("ppal-read-device", { path });

  async function trackName(path: string): Promise<string | undefined> {
    return (await call<{ name?: string }>("ppal-read-track", { path })).name;
  }

  it("takes back a drum pad's new track in one step", async () => {
    const before = await trackCount();

    await call("ppal-duplicate", {
      type: "drum-pad",
      path: "t0/d0/pC1",
      toPath: "t+",
    });
    expect(await trackCount()).toBe(before + 1);

    await undo();
    expect(await trackCount()).toBe(before);
  });

  it("takes back a track converted to a Drum Rack in one step", async () => {
    const before = await trackCount();

    await call("ppal-update-track", { path: LEAD, convert: "drum-rack" });
    expect(await trackCount()).toBe(before + 1);

    await undo();
    expect(await trackCount()).toBe(before);
  });

  it("brings back a source track Live removed, in one step", async () => {
    const path = `t${await createMidiTrack(ctx.client!)}`;
    const instrument = await createTestDeviceAt(ctx.client!, "Operator", path);
    const { type } = await readDevice(instrument);
    const before = await trackCount();

    await call("ppal-update-track", { path, convert: "drum-rack" });
    expect((await readDevice(`${path}/d0`)).type).toContain("drum-rack");

    await undo();
    expect(await trackCount()).toBe(before);
    expect((await readDevice(instrument)).type).toBe(type);
  });

  // The settings carried to the new track join the conversion's step. The routing
  // channel isn't written: it would have to wait, and be a step of its own.
  it("brings back a removed source with mix settings to carry, in one step", async () => {
    const path = `t${await createMidiTrack(ctx.client!)}`;
    const instrument = await createTestDeviceAt(ctx.client!, "Operator", path);
    const { type } = await readDevice(instrument);

    await call("ppal-update-track", {
      path,
      gainDb: -12,
      inputRoutingType: "Computer Keyboard",
    });
    await call("ppal-update-track", { path, inputRoutingChannel: "Ch. 3" });
    await call("ppal-update-track", { path, convert: "drum-rack" });
    expect((await readDevice(`${path}/d0`)).type).toContain("drum-rack");

    await undo();
    expect((await readDevice(instrument)).type).toBe(type);
  });

  // No type change is pending, so the route writes this channel in the same tick.
  it("brings back a removed source whose channel was carried, in one step", async () => {
    const path = `t${await createMidiTrack(ctx.client!)}`;
    const instrument = await createTestDeviceAt(ctx.client!, "Operator", path);
    const { type } = await readDevice(instrument);

    await call("ppal-update-track", { path, inputRoutingChannel: "Ch. 3" });

    const result = await call("ppal-update-track", {
      path,
      convert: "drum-rack",
    });

    expect(JSON.stringify(result)).not.toContain("except");
    expect((await readDevice(`${path}/d0`)).type).toContain("drum-rack");

    await undo();
    expect((await readDevice(instrument)).type).toBe(type);
  });

  it("brings back a removed source and the routing of a track that listened to it, in one step", async () => {
    const path = `t${await createMidiTrack(ctx.client!)}`;
    const instrument = await createTestDeviceAt(ctx.client!, "Operator", path);
    const { type } = await readDevice(instrument);
    const name = "Undo Source";

    await call("ppal-update-track", { path, name });

    const listener = await call<{ id: string }>("ppal-create-track", {
      type: "audio",
      name: "Undo Listener",
    });

    const input = async (): Promise<Array<string | undefined>> => {
      const track = await call<InputRead>("ppal-read-track", {
        id: listener.id,
        include: ["routings"],
      });

      return [track.inputRoutingType?.name, track.inputRoutingChannel?.name];
    };

    await call("ppal-update-track", {
      id: listener.id,
      inputRoutingType: name,
    });
    // Live picks the channel a tick after the type.
    await sleep(SETTLE_MS);

    const routed = await input();

    expect(routed[0]).toBe(name);

    const before = await trackCount();

    await call("ppal-update-track", { path, convert: "drum-rack" });
    expect((await readDevice(`${path}/d0`)).type).toContain("drum-rack");
    // Live drops the routing with the source.
    expect((await input())[0]).not.toBe(name);

    await undo();
    await sleep(SETTLE_MS);
    expect(await trackCount()).toBe(before);
    expect((await readDevice(instrument)).type).toBe(type);
    expect(await input()).toStrictEqual(routed);
  });

  it("takes back the conversion first, then the rename sent with it", async () => {
    const before = await trackCount();
    const name = await trackName(LEAD);

    await call("ppal-update-track", {
      path: LEAD,
      name: "Undo Probe",
      convert: "drum-rack",
    });
    expect(await trackCount()).toBe(before + 1);

    await undo();
    expect(await trackCount()).toBe(before);
    expect(await trackName(LEAD)).toBe("Undo Probe");

    await undo();
    expect(await trackName(LEAD)).toBe(name);
  });

  it.skipIf(LIVE_12_3)(
    "brings back the sliced Simpler a Drum Rack replaced, in one step",
    async () => {
      const path = `t${await createMidiTrack(ctx.client!)}`;
      const simpler = await createTestDeviceAt(ctx.client!, "Simpler", path);

      await call("ppal-update-device", {
        path: simpler,
        params: [{ name: "sample", value: DRUM_LOOP_FILE }],
      });
      await call("ppal-update-device", {
        path: simpler,
        params: [
          { name: "playbackMode", value: "slicing" },
          { name: "sliceBy", value: "region" },
          { name: "sliceRegions", value: "4" },
        ],
      });

      const { type } = await readDevice(simpler);

      await call("ppal-update-device", {
        path: simpler,
        actions: ["sliceToDrumRack"],
      });
      expect((await readDevice(simpler)).type).toContain("drum-rack");

      await undo();

      const restored = await readDevice(simpler);

      expect(restored.type).toBe(type);
      expect(
        (await readParam(ctx.client!, restored.id, "sliceRegions")).value,
      ).toBe(4);
    },
  );

  it("takes back every setting copyParamsFrom wrote in one step", async () => {
    const path = `t${await createMidiTrack(ctx.client!)}`;
    const source = await createTestDeviceAt(ctx.client!, "Compressor", path);
    const target = await createTestDeviceAt(ctx.client!, "Compressor", path);
    const targetId = await readIdAtPath(
      ctx.client!,
      "ppal-read-device",
      target,
    );
    const output = paramName("Compressor", "Output");
    const settings = async (): Promise<unknown[]> => [
      (await readParam(ctx.client!, targetId, "Threshold")).value,
      (await readParam(ctx.client!, targetId, output)).value,
      (await readParam(ctx.client!, targetId, "Dry/Wet")).value,
    ];

    await call("ppal-update-device", {
      path: source,
      params: [
        { name: "Threshold", value: -30 },
        { name: output, value: 3 },
        { name: "Dry/Wet", value: 50 },
      ],
    });

    const before = await settings();

    await call("ppal-update-device", { path: target, copyParamsFrom: source });

    const copied = await settings();

    expect(copied.filter((value, i) => value === before[i])).toStrictEqual([]);

    await undo();
    expect(await settings()).toStrictEqual(before);
  });
});
