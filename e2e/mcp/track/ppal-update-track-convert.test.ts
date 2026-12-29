// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

/**
 * E2E tests for update-track's `convert`: a track's devices go onto a pad of a
 * new Drum Rack, on a new track. It needs the Producer Pal remote script.
 *
 * The tests share one Live session, and the first one runs before any track is
 * added: it names the test Set's grouped track by index.
 *
 * Run with: npm run e2e:mcp -- track/ppal-update-track-convert
 */
import { describe, expect, it } from "vitest";
import {
  createMidiTrack,
  createTestDevice,
  createTestDeviceAt,
  getToolErrorMessage,
  parseToolResult,
  setupMcpTestContext,
  sleep,
} from "../mcp-test-helpers.ts";
import {
  REMOTE_SCRIPT_E2E,
  requireRemoteScript,
} from "../device/helpers/remote-script-test-helpers.ts";

interface Entry {
  id: string;
  path?: string;
  detail?: string;
  converted?: {
    track: { id: string; path: string; name: string };
    sourceRemoved?: boolean;
  };
}

interface PathRead {
  id: string;
  path: string;
  name?: string;
  gainDb?: number;
  pan?: number;
}

interface MixRead extends PathRead {
  deviceCount?: number;
  sends?: Array<{ gainDb: number }>;
  state?: string;
  monitoringState?: string;
  inputRoutingType?: { name: string };
  inputRoutingChannel?: { name: string };
  outputRoutingType?: { name: string };
  outputRoutingChannel?: { name: string };
}

interface DeviceRead {
  type: string;
  parameters?: Array<{ name: string; value: unknown }>;
}

interface TrackRead {
  path: string;
  hasProducerPalDevice?: boolean;
}

/** The test Set's "Child": no clips, and the only track in its group. */
const ONLY_CHILD = "t10";
/** The test Set's "Lead": a Drift and a Compressor, with clips. */
const WITH_CLIPS = "t3";
/** The test Set's empty MIDI track. */
const NO_DEVICES = "t8";

describe.skipIf(!REMOTE_SCRIPT_E2E)("update-track convert", () => {
  requireRemoteScript();

  const ctx = setupMcpTestContext({ once: true });

  /**
   * Call update-track.
   * @param args - Its arguments
   * @returns The raw tool result
   */
  function update(args: Record<string, unknown>): Promise<unknown> {
    return ctx.client!.callTool({ name: "ppal-update-track", arguments: args });
  }

  /**
   * The type of the device at a path.
   * @param path - The device's path
   * @returns Its type
   */
  async function deviceType(path: string): Promise<string> {
    const device = parseToolResult<DeviceRead>(
      await ctx.client!.callTool({
        name: "ppal-read-device",
        arguments: { path },
      }),
    );

    return device.type;
  }

  /**
   * Read a track's mixer, routing and monitoring.
   * @param target - Its id or path
   * @returns The read
   */
  async function readMix(target: {
    id?: string;
    path?: string;
  }): Promise<MixRead> {
    return parseToolResult<MixRead>(
      await ctx.client!.callTool({
        name: "ppal-read-track",
        arguments: { ...target, include: ["mixer", "routings"] },
      }),
    );
  }

  /**
   * Make a track after the others.
   * @param type - Its type
   * @param name - Its name
   * @returns Its id and path
   */
  async function createNamedTrack(
    type: "audio" | "midi",
    name: string,
  ): Promise<PathRead> {
    const track = parseToolResult<PathRead>(
      await ctx.client!.callTool({
        name: "ppal-create-track",
        arguments: { type, name },
      }),
    );

    await sleep(150);

    return track;
  }

  /**
   * Remove what the user's default track preset puts on a new track: an audio
   * effect gives a MIDI track an audio output, which can't go to a MIDI track.
   * @param track - The track
   */
  async function clearDevices({ id, path }: PathRead): Promise<void> {
    const { deviceCount = 0 } = await readMix({ id });

    if (deviceCount === 0) {
      return;
    }

    await ctx.client!.callTool({
      name: "ppal-delete",
      arguments: {
        type: "device",
        path: Array.from(
          { length: deviceCount },
          (_, i) => `${path}/d${i}`,
        ).join(","),
      },
    });
    await sleep(150);
  }

  /**
   * What a Compressor's sidechain listens to.
   * @param id - The Compressor's id
   * @returns The source track's id and the channel
   */
  async function readSidechain(id: string): Promise<unknown[]> {
    const device = parseToolResult<DeviceRead>(
      await ctx.client!.callTool({
        name: "ppal-read-device",
        arguments: { id, include: ["params"], paramSearch: "sidechain" },
      }),
    );

    return ["sidechainSourceTrackId", "sidechainChannel"].map(
      (param) => device.parameters?.find(({ name }) => name === param)?.value,
    );
  }

  /**
   * Set device params in one call.
   * @param id - The device's id
   * @param params - Their values, by name, in order
   */
  async function setParams(
    id: string,
    params: Record<string, string>,
  ): Promise<void> {
    await ctx.client!.callTool({
      name: "ppal-update-device",
      arguments: {
        id,
        params: Object.entries(params).map(([name, value]) => ({
          name,
          value,
        })),
      },
    });
  }

  it("refuses the track Live would crash on, and Live keeps running", async () => {
    const refused = await update({ path: ONLY_CHILD, convert: "drum-rack" });

    expect(getToolErrorMessage(refused)).toContain(
      "not converted: Live can't convert a track with no clips that is the only track in its group",
    );

    // Still answering, and the track is still there with its instrument.
    expect(await deviceType(`${ONLY_CHILD}/d0`)).toContain("instrument");
  });

  /**
   * The Set's tracks, to count them and to find the Producer Pal host.
   * @returns Every regular track
   */
  async function readTracks(): Promise<TrackRead[]> {
    const liveSet = parseToolResult<{ tracks: TrackRead[] }>(
      await ctx.client!.callTool({
        name: "ppal-read-live-set",
        arguments: { include: ["tracks"] },
      }),
    );

    return liveSet.tracks;
  }

  it("refuses the track holding the Producer Pal device, and changes nothing", async () => {
    const before = await readTracks();
    const host = before.find((track) => track.hasProducerPalDevice);

    expect(host).toBeDefined();

    const refused = await update({ path: host!.path, convert: "drum-rack" });

    expect(getToolErrorMessage(refused)).toContain(
      "not converted: the track holds the Producer Pal device",
    );

    await sleep(150);

    const after = await readTracks();

    expect(after).toHaveLength(before.length);
    expect(after.find((track) => track.hasProducerPalDevice)?.path).toBe(
      host!.path,
    );
  });

  it("refuses a track with no devices, a group track and a return track", async () => {
    expect(
      getToolErrorMessage(
        await update({ path: NO_DEVICES, convert: "drum-rack" }),
      ),
    ).toContain("not converted: the track has no devices");
    expect(
      getToolErrorMessage(await update({ path: "t9", convert: "drum-rack" })),
    ).toContain("not converted: a group track has no devices to convert");
    expect(
      getToolErrorMessage(await update({ path: "rt0", convert: "drum-rack" })),
    ).toContain("not converted: only a regular track can be converted");
  });

  it("keeps the other edits when the conversion is refused", async () => {
    const entry = parseToolResult<Entry>(
      await update({ path: NO_DEVICES, mute: true, convert: "drum-rack" }),
    );

    expect(entry.path).toBe(NO_DEVICES);
    expect(entry.detail).toContain("not converted: the track has no devices");
    expect(entry.converted).toBeUndefined();

    await update({ path: NO_DEVICES, mute: false });
  });

  it("keeps a track that has clips, and puts the new track right after it", async () => {
    const entry = parseToolResult<Entry>(
      await update({ path: WITH_CLIPS, convert: "drum-rack" }),
    );

    expect(entry.path).toBe(WITH_CLIPS);
    expect(entry.detail).toBeUndefined();
    expect(entry.converted?.track.path).toBe("t4");
    expect(entry.converted?.sourceRemoved).toBeUndefined();

    await sleep(150);

    expect(await deviceType("t4/d0")).toContain("drum-rack");
    // The devices are on pad C1, and the source still has its own.
    expect(await deviceType("t4/d0/pC1/d0")).toContain("instrument");
    expect(await deviceType(`${WITH_CLIPS}/d0`)).toContain("instrument");
  });

  it("says when Live removed a track that had no clips", async () => {
    const index = await createMidiTrack(ctx.client!);

    await createTestDevice(ctx.client!, "Operator", `t${index}`);
    await update({ path: `t${index}`, name: "No Clips" });

    const entry = parseToolResult<Entry>(
      await update({ path: `t${index}`, convert: "drum-rack" }),
    );

    expect(entry.path).toBeUndefined();
    expect(entry.detail).toContain("Live removed it");
    expect(entry.converted?.sourceRemoved).toBe(true);
    // The new track takes the old one's place and name.
    expect(entry.converted?.track).toStrictEqual(
      expect.objectContaining({ path: `t${index}`, name: "No Clips" }),
    );
    expect(entry.converted?.track.id).not.toBe(entry.id);

    await sleep(150);

    expect(await deviceType(`t${index}/d0`)).toContain("drum-rack");
  });

  it("puts the call's mixer values on the new track when Live removed the source", async () => {
    const index = await createMidiTrack(ctx.client!);

    await createTestDevice(ctx.client!, "Operator", `t${index}`);

    const entry = parseToolResult<Entry>(
      await update({
        path: `t${index}`,
        gainDb: -6,
        pan: -0.5,
        convert: "drum-rack",
      }),
    );

    expect(entry.converted?.sourceRemoved).toBe(true);

    await sleep(150);

    const kit = parseToolResult<PathRead>(
      await ctx.client!.callTool({
        name: "ppal-read-track",
        arguments: { id: entry.converted!.track.id, include: ["mixer"] },
      }),
    );

    expect(kit.gainDb).toBeCloseTo(-6, 1);
    expect(kit.pan).toBeCloseTo(-0.5, 2);
  });

  it("carries the source's own mix settings over when Live removed it", async () => {
    const index = await createMidiTrack(ctx.client!);

    await createTestDevice(ctx.client!, "Operator", `t${index}`);
    await update({
      path: `t${index}`,
      gainDb: -12,
      pan: -0.5,
      mute: true,
      monitoringState: "in",
      sends: [{ return: "A", gainDb: -6 }],
      outputRoutingType: "FX Bus",
      inputRoutingType: "Computer Keyboard",
    });
    // On its own: Live offers a new type's channels a tick after the type.
    await sleep(150);
    await update({ path: `t${index}`, inputRoutingChannel: "Ch. 3" });
    await sleep(150);

    const source = await readMix({ path: `t${index}` });

    expect(source.inputRoutingType?.name).toBe("Computer Keyboard");
    expect(source.inputRoutingChannel?.name).toBe("Ch. 3");

    const entry = parseToolResult<Entry>(
      await update({ path: `t${index}`, convert: "drum-rack" }),
    );

    expect(entry.converted?.sourceRemoved).toBe(true);
    expect(entry.detail).toContain(
      'its devices, name, mixer, routing and monitoring are on the new track, except inputRoutingChannel "Ch. 3"',
    );
    // Live settles on the bus's only channel by itself.
    expect(entry.detail).not.toContain("outputRoutingChannel");

    await sleep(150);

    const kit = await readMix({ id: entry.converted!.track.id });

    expect(kit.gainDb).toBeCloseTo(-12, 1);
    expect(kit.pan).toBeCloseTo(-0.5, 2);
    expect(kit.sends?.[0]?.gainDb).toBeCloseTo(-6, 1);
    // Another track of the Set may be soloed.
    expect(kit.state).toMatch(/^muted/);
    expect(kit.monitoringState).toBe("in");
    expect(kit.outputRoutingType?.name).toBe("FX Bus");
    expect(kit.outputRoutingChannel?.name).toBe(
      source.outputRoutingChannel?.name,
    );
    expect(kit.inputRoutingType?.name).toBe("Computer Keyboard");
  });

  it("names the routings other tracks lost with a removed source, and they can be set again", async () => {
    const name = "Routed Kit";
    const index = await createMidiTrack(ctx.client!);

    await createTestDevice(ctx.client!, "Operator", `t${index}`);
    await update({ path: `t${index}`, name });

    const listener = await createNamedTrack("audio", "Kit Listener");
    const feeder = await createNamedTrack("midi", "Kit Feeder");

    await clearDevices(feeder);

    const compressor = await createTestDevice(
      ctx.client!,
      "Compressor",
      listener.path,
    );

    const routings = async (): Promise<unknown[]> => {
      const input = await readMix({ id: listener.id });
      const output = await readMix({ id: feeder.id });

      return [
        input.inputRoutingType?.name,
        input.inputRoutingChannel?.name,
        output.outputRoutingType?.name,
        ...(await readSidechain(compressor)),
      ];
    };

    const source = await readMix({ path: `t${index}` });

    await update({ id: listener.id, inputRoutingType: name });
    await update({ id: feeder.id, outputRoutingType: name });
    await setParams(compressor, { sidechainSourceTrackId: source.id });
    // Live offers a new type's channels a tick after the type.
    await sleep(150);
    await update({ id: listener.id, inputRoutingChannel: "Pre FX" });
    await setParams(compressor, { sidechainChannel: "Pre FX" });
    await sleep(150);

    const feederChannel = (await readMix({ id: feeder.id }))
      .outputRoutingChannel?.name;

    expect(await routings()).toStrictEqual([
      name,
      "Pre FX",
      name,
      source.id,
      "Pre FX",
    ]);

    const entry = parseToolResult<Entry>(
      await update({ path: `t${index}`, convert: "drum-rack" }),
    );

    expect(entry.converted?.sourceRemoved).toBe(true);
    await sleep(150);

    const made = entry.converted!.track.id;
    const [inputType, , outputType, sidechain] = await routings();

    expect(inputType).toBe("No Input");
    expect(entry.detail).toContain(
      "; routing lost on other tracks, to set again: ",
    );
    expect(entry.detail).toContain(
      `${listener.path} (id ${listener.id}) inputRoutingType "${name}" and inputRoutingChannel "Pre FX"`,
    );
    // Whatever Live did to the others, the entry says so.
    expect(
      entry.detail?.includes(`(id ${feeder.id}) outputRoutingType "${name}"`),
    ).toBe(outputType !== name);
    expect(
      entry.detail?.includes(
        `(id ${compressor}) sidechainSourceTrackId "${made}" and sidechainChannel "Pre FX"`,
      ),
    ).toBe(sidechain !== made);

    // As the entry suggests: each type and its channel in one call.
    await update({
      id: listener.id,
      inputRoutingType: name,
      inputRoutingChannel: "Pre FX",
    });
    await update({
      id: feeder.id,
      outputRoutingType: name,
      outputRoutingChannel: feederChannel,
    });
    await setParams(compressor, {
      sidechainSourceTrackId: made,
      sidechainChannel: "Pre FX",
    });
    await sleep(300);
    expect(await routings()).toStrictEqual([
      name,
      "Pre FX",
      name,
      made,
      "Pre FX",
    ]);
  });

  it("doesn't ask to route audio into the new track, which takes MIDI", async () => {
    const name = "Audio Source";
    const source = await createNamedTrack("audio", name);
    const feeder = await createNamedTrack("audio", "Audio Feeder");

    await createTestDevice(ctx.client!, "Reverb", source.path);
    await update({ id: feeder.id, outputRoutingType: name });
    await sleep(150);
    expect((await readMix({ id: feeder.id })).outputRoutingType?.name).toBe(
      name,
    );

    const entry = parseToolResult<Entry>(
      await update({ id: source.id, convert: "drum-rack" }),
    );

    expect(entry.converted?.sourceRemoved).toBe(true);
    expect(entry.detail).toContain(
      `; routing lost on other tracks, which the new track can't take: ${feeder.path} (id ${feeder.id}) outputRoutingType`,
    );
    expect(entry.detail).not.toContain("to set again");
  });

  it("writes a take lane named after a converting track on the lane's own track", async () => {
    // x is converted and kept (it has a clip), so the new track shifts y, which
    // holds the lane, from y to y + 1; the track now at y must stay untouched.
    const x = await createMidiTrack(ctx.client!);
    const y = await createMidiTrack(ctx.client!);

    await createTestDeviceAt(ctx.client!, "Operator", `t${x}`);
    await ctx.client!.callTool({
      name: "ppal-create-clip",
      arguments: { path: `t${x}/s0`, notes: "C3 1|1" },
    });
    await update({ path: `t${y}/l+`, name: "Before" });

    const entries = parseToolResult<Array<Entry & { name?: string }>>(
      await update({
        path: `t${x},t${y}/l0`,
        name: "Kit,After",
        convert: "drum-rack",
      }),
    );

    await sleep(150);

    expect(entries[1]?.path).toBe(`t${y + 1}/l0`);

    const lane = parseToolResult<PathRead>(
      await ctx.client!.callTool({
        name: "ppal-read-track",
        arguments: { id: entries[1]!.id },
      }),
    );

    expect(lane.path).toBe(`t${y + 1}/l0`);
    expect(lane.name).toBe("After");
  });

  it("names every track and new track where it sits when several are converted", async () => {
    // Three new tracks x < y < z. Converting in descending order: z has no
    // clips so Live replaces it in place; y and x are kept, and each adds a
    // track that shifts the ones after it.
    const [x, y, z] = [
      await createMidiTrack(ctx.client!),
      await createMidiTrack(ctx.client!),
      await createMidiTrack(ctx.client!),
    ] as [number, number, number];

    for (const index of [x, y, z]) {
      await createTestDeviceAt(ctx.client!, "Operator", `t${index}`);
    }

    for (const index of [x, y]) {
      await ctx.client!.callTool({
        name: "ppal-create-clip",
        arguments: { path: `t${index}/s0`, notes: "C3 1|1" },
      });
    }

    const entries = parseToolResult<Entry[]>(
      await update({
        path: `t${z},t${y},t${x}`,
        convert: "drum-rack",
      }),
    );

    await sleep(150);

    // Where Live put everything: x, its kit, y, its kit, z's replacement.
    expect(entries.map((entry) => entry.path)).toStrictEqual([
      undefined,
      `t${y + 1}`,
      `t${x}`,
    ]);
    expect(entries.map((entry) => entry.converted?.track.path)).toStrictEqual([
      `t${z + 2}`,
      `t${y + 2}`,
      `t${x + 1}`,
    ]);

    // Every reported path names the same object when read back by id. z's own
    // entry has no path, since its track was replaced.
    const reported = entries
      .flatMap((entry) => [entry, entry.converted?.track])
      .filter((track) => track?.path != null);

    expect(reported).toHaveLength(5);

    for (const track of reported) {
      const read = parseToolResult<PathRead>(
        await ctx.client!.callTool({
          name: "ppal-read-track",
          arguments: { id: track!.id },
        }),
      );

      expect(read.path).toBe(track!.path);
    }
  });
});
