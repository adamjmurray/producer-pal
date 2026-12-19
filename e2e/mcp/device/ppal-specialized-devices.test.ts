// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

/**
 * E2E tests for the specialized-device interface layer (pseudo-params, actions,
 * options, modulations) against real Ableton Live.
 *
 * The ~318 unit tests validate index<->label logic against mocks, but cannot
 * catch a wrong LOM property name or a reordered enum vs real Live (mocks have
 * masked exactly those bugs). These read+write round-trips exercise each
 * specialized device class against a running Live, and assert raw `_index`
 * values for the hardcoded enums on the no-_list devices (Drift's mod matrix +
 * voice config, Roar's routing mode) so a future Live reordering is caught.
 * Roar additionally exposes a routing_mode_list, so its catalog is checked
 * against Live's authoritative list (a non-circular guard).
 *
 * Run with: npm run e2e:mcp -- ppal-specialized-devices
 */
import { describe, expect, it } from "vitest";
import {
  createTestDevice,
  parseToolResult,
  parseToolResultWithWarnings,
  SAMPLE_FILE,
  setConfig,
  setupMcpTestContext,
  sleep,
  trackIndexFromPath,
} from "../mcp-test-helpers";
import { callForParamError } from "./helpers/device-param-test-helpers.ts";
import { SAMPLE_FILE_REPORTED } from "../e2e-test-set.ts";

interface PseudoParam {
  id?: string;
  name: string;
  value?: unknown;
  ok?: boolean;
  detail?: string;
  unit?: string;
  state?: string;
}

interface ModulationRoute {
  target: string;
  source: string;
  amount: number;
}

interface ActionInfo {
  name: string;
  signature: string;
  description: string;
}

interface ReadDeviceResult {
  id: string;
  type: string;
  sample?: string;
  parameters?: PseudoParam[];
  options?: Record<string, unknown>;
  modulations?: ModulationRoute[];
  actions?: ActionInfo[];
}

// Reuse one Live session across the suite (each test makes its own fresh
// track/device, so accumulated state is harmless and this avoids ~9 reopens).
const ctx = setupMcpTestContext({ once: true });

/**
 * Create a fresh track of the given type and return its index.
 * Instrument tracks reject a second instrument, so each instrument test needs
 * its own clean track.
 */
async function createTrack(type: "midi" | "audio"): Promise<number> {
  const result = await ctx.client!.callTool({
    name: "ppal-create-track",
    arguments: { type },
  });
  const { path } = parseToolResult<{ path: string }>(result);

  await sleep(100);

  return trackIndexFromPath(path);
}

/** Create an instrument on a fresh MIDI track; returns the device id. */
async function createInstrument(deviceName: string): Promise<string> {
  const trackIndex = await createTrack("midi");

  return createTestDevice(ctx.client!, deviceName, `t${trackIndex}`);
}

/** Create an audio effect on a fresh audio track; returns the device id. */
async function createEffect(deviceName: string): Promise<string> {
  const trackIndex = await createTrack("audio");

  return createTestDevice(ctx.client!, deviceName, `t${trackIndex}`);
}

/** Read a device, optionally with includes / paramSearch. */
async function readDevice(
  deviceId: string,
  include?: string[],
  paramSearch?: string,
): Promise<ReadDeviceResult> {
  const args: Record<string, unknown> = { id: deviceId };

  if (include) {
    args.include = include;
  }

  if (paramSearch) {
    args.paramSearch = paramSearch;
  }

  return parseToolResult<ReadDeviceResult>(
    await ctx.client!.callTool({ name: "ppal-read-device", arguments: args }),
  );
}

/** Look up a pseudo-param value by name from a read result. */
function paramValue(device: ReadDeviceResult, name: string): unknown {
  return device.parameters?.find((p) => p.name === name)?.value;
}

/** Apply an update-device call and let Live settle. */
async function updateDevice(
  deviceId: string,
  args: Record<string, unknown>,
): Promise<void> {
  await ctx.client!.callTool({
    name: "ppal-update-device",
    arguments: { id: deviceId, ...args },
  });

  await sleep(100);
}

/**
 * Write a sample path to a device and hand back what the entry said about it.
 * @param deviceId - The device to write to
 * @param samplePath - The sample path to write
 * @returns The result's param entries
 */
async function writeSample(
  deviceId: string,
  samplePath: string,
): Promise<PseudoParam[] | undefined> {
  const { data } = parseToolResultWithWarnings<{ params?: PseudoParam[] }>(
    await ctx.client!.callTool({
      name: "ppal-update-device",
      arguments: {
        id: deviceId,
        params: [{ name: "sample", value: samplePath }],
      },
    }),
  );

  await sleep(100);

  return data.params;
}

/**
 * Write a sample path that won't land. It is all the call asks, so the call
 * fails.
 * @param deviceId - The device to write to
 * @param samplePath - The sample path to write
 * @returns The error message
 */
async function failedSampleWrite(
  deviceId: string,
  samplePath: string,
): Promise<string> {
  const message = await callForParamError(ctx.client!, "ppal-update-device", {
    id: deviceId,
    params: [{ name: "sample", value: samplePath }],
  });

  await sleep(100);

  return message;
}

describe("specialized devices: Drift", () => {
  it("round-trips mod-matrix slots and asserts the raw indices", async () => {
    // ppal-live-api is excluded from the default e2e tool whitelist; re-enable
    // so we can read the raw `_index` props and catch a reordered enum.
    await setConfig({ liveApiEnabled: true });
    await sleep(50);

    const id = await createInstrument("Drift");

    await updateDevice(id, {
      params: [
        { name: "mod1Source", value: "LFO" },
        { name: "mod1Target", value: "LP Frequency" },
      ],
    });

    const after = await readDevice(id, ["params"], "mod1");

    expect(paramValue(after, "mod1Source")).toBe("LFO");
    expect(paramValue(after, "mod1Target")).toBe("LP Frequency");

    // Raw indices (SOURCES[2]="LFO", TARGETS[6]="LP Frequency") — the
    // authoritative check that our hardcoded enum order matches Live.
    const raw = parseToolResult<{
      results: number[];
    }>(
      await ctx.client!.callTool({
        name: "ppal-live-api",
        arguments: {
          path: `id ${id}`,
          operations: [
            { type: "get-property", property: "mod_matrix_source_1_index" },
            { type: "get-property", property: "mod_matrix_target_1_index" },
          ],
        },
      }),
    );

    expect(raw.results[0]).toBe(2);
    expect(raw.results[1]).toBe(6);
  });

  it("validates pitchBendRange (Live reverts out-of-range, does not clamp)", async () => {
    const id = await createInstrument("Drift");

    // Read the update's own response here (the shared helper discards it):
    // the write reports what the pseudo-param reads as, so the caller needs no
    // follow-up read. A pseudo-param is a device property, so it has no id.
    const written = parseToolResult<{ params?: PseudoParam[] }>(
      await ctx.client!.callTool({
        name: "ppal-update-device",
        arguments: { id, params: [{ name: "pitchBendRange", value: "12" }] },
      }),
    );

    await sleep(100);

    expect(written.params).toStrictEqual([
      { name: "pitchBendRange", value: 12 },
    ]);
    expect(
      paramValue(
        await readDevice(id, ["params"], "pitchBendRange"),
        "pitchBendRange",
      ),
    ).toBe(12);

    // 13 is out of range (max 12). Live silently reverts, so we refuse the
    // write rather than send it — the value must stay at 12. It was all the
    // call asked, so the call fails, and nothing warns.
    const refused = await callForParamError(ctx.client!, "ppal-update-device", {
      id,
      params: [{ name: "pitchBendRange", value: "13" }],
    });

    await sleep(100);

    expect(refused).toContain(
      'no param landed — "pitchBendRange": pitchBendRange must be an integer 0-12 (got "13")',
    );
    expect(
      paramValue(
        await readDevice(id, ["params"], "pitchBendRange"),
        "pitchBendRange",
      ),
    ).toBe(12);
  });

  it("round-trips voiceMode + voiceCount and asserts their raw indices", async () => {
    await setConfig({ liveApiEnabled: true });
    await sleep(50);

    const id = await createInstrument("Drift");

    await updateDevice(id, {
      params: [
        { name: "voiceMode", value: "Stereo" },
        { name: "voiceCount", value: "16" },
      ],
    });

    const after = await readDevice(id, ["params"]);

    expect(paramValue(after, "voiceMode")).toBe("Stereo");
    expect(paramValue(after, "voiceCount")).toBe(16);

    // Drift has no queryable _list for these enums, so we can't compare against
    // Live's authoritative order the way Roar's routing_mode_list check does.
    // These raw-index asserts pin the property name and OUR catalog's position
    // (VOICE_MODES[2]="Stereo", VOICE_COUNTS[2]=16; verified vs Live 12.4
    // 2026-05-25): they catch a renamed property or an accidental edit to our
    // catalog order, but NOT Live silently reordering its own enum — write and
    // read both use this same catalog, so that drift stays invisible to CI and
    // is only caught by re-running the manual probe-vs-Live.
    const raw = parseToolResult<{ results: number[] }>(
      await ctx.client!.callTool({
        name: "ppal-live-api",
        arguments: {
          path: `id ${id}`,
          operations: [
            { type: "get-property", property: "voice_mode_index" },
            { type: "get-property", property: "voice_count_index" },
          ],
        },
      }),
    );

    expect(raw.results[0]).toBe(2);
    expect(raw.results[1]).toBe(2);
  });
});

describe("specialized devices: Wavetable", () => {
  it("exposes category/wavetable/modulatable catalogs via options", async () => {
    const id = await createInstrument("Wavetable");
    const { options } = await readDevice(id, ["options"]);

    expect(Array.isArray(options?.oscWavetableCategories)).toBe(true);
    expect(
      (options!.oscWavetableCategories as string[]).length,
    ).toBeGreaterThan(0);
    expect((options!.osc1Wavetables as string[]).length).toBeGreaterThan(0);
    expect(options?.modulatableParameters as string[]).toContain("Flt 1 Freq");
  });

  it("adds and clears a modulation-matrix route", async () => {
    const id = await createInstrument("Wavetable");

    await updateDevice(id, {
      actions: ["setModulation('Flt 1 Freq','LFO 1',0.5)"],
    });

    const routes = (await readDevice(id, ["options"])).modulations ?? [];
    const route = routes.find(
      (r) => r.target === "Flt 1 Freq" && r.source === "LFO 1",
    );

    expect(route?.amount).toBeCloseTo(0.5, 5);

    await updateDevice(id, {
      actions: ["clearModulation('Flt 1 Freq','LFO 1')"],
    });

    const cleared = (await readDevice(id, ["options"])).modulations ?? [];

    expect(
      cleared.some((r) => r.target === "Flt 1 Freq" && r.source === "LFO 1"),
    ).toBe(false);
  });

  it('lists mod-matrix actions via include: ["actions"]', async () => {
    const id = await createInstrument("Wavetable");
    const { actions } = await readDevice(id, ["actions"]);

    expect((actions ?? []).map((a) => a.name)).toStrictEqual(
      expect.arrayContaining([
        "setModulation",
        "clearModulation",
        "addModulationTarget",
      ]),
    );

    const setMod = actions?.find((a) => a.name === "setModulation");

    expect(setMod?.signature).toContain("setModulation(");
    expect(setMod?.description.length).toBeGreaterThan(0);
  });

  it("surfaces the degrees unit on an LFO Offset param (param-values)", async () => {
    const id = await createInstrument("Wavetable");
    const device = await readDevice(id, ["param-values"], "LFO 1 Offset");
    const phaseParam = device.parameters?.find(
      (p) => p.name === "LFO 1 Offset",
    );

    expect(phaseParam).toBeDefined();
    expect(phaseParam?.unit).toBe("degrees");
  });

  it("round-trips osc category + wavetable (category scopes the list)", async () => {
    const id = await createInstrument("Wavetable");

    await updateDevice(id, {
      params: [{ name: "osc1Category", value: "Harmonics" }],
    });

    const afterCategory = await readDevice(id, ["params"], "osc1Category");

    expect(paramValue(afterCategory, "osc1Category")).toBe("Harmonics");

    // The wavetable list is scoped to the selected category; pick its first.
    const wavetables = (await readDevice(id, ["options"])).options
      ?.osc1Wavetables as string[];
    const target = wavetables[0]!;

    await updateDevice(id, {
      params: [{ name: "osc1Wavetable", value: target }],
    });

    expect(
      paramValue(
        await readDevice(id, ["params"], "osc1Wavetable"),
        "osc1Wavetable",
      ),
    ).toBe(target);
  });
});

describe("specialized devices: Compressor", () => {
  it("round-trips sidechain source + channel and clears to No Input", async () => {
    const id = await createEffect("Compressor");
    const sourceIds = (await readDevice(id, ["options"])).options
      ?.sidechainSourceTrackIds as string[];

    expect(sourceIds.length).toBeGreaterThan(0);

    const sourceId = sourceIds[0]!;

    // Apply source before channel — the valid channels are scoped to the
    // selected source, so set the source first, then read the catalog.
    await updateDevice(id, {
      params: [{ name: "sidechainSourceTrackId", value: sourceId }],
    });

    const channels = (await readDevice(id, ["options"])).options
      ?.sidechainChannels as string[];

    expect(channels.length).toBeGreaterThan(0);

    const channel = channels.includes("Pre FX") ? "Pre FX" : channels[0]!;

    await updateDevice(id, {
      params: [{ name: "sidechainChannel", value: channel }],
    });

    const routed = await readDevice(id, ["params"], "sidechain");

    expect(paramValue(routed, "sidechainSourceTrackId")).toBe(sourceId);
    expect(paramValue(routed, "sidechainChannel")).toBe(channel);

    await updateDevice(id, {
      params: [{ name: "sidechainSourceTrackId", value: "null" }],
    });

    expect(
      paramValue(
        await readDevice(id, ["params"], "sidechainSourceTrackId"),
        "sidechainSourceTrackId",
      ),
    ).toBeNull();
  });

  it("resolves a sidechain source track with an all-digit name", async () => {
    // Live reports an all-digit track name as a number, not a string. The
    // sidechain source is matched by name against Live's own (always-string)
    // routing display_name, so this used to silently miss for any Set with a
    // numerically-named track — the read claimed no source was set at all.
    const sourceTrackIndex = await createTrack("audio");

    await ctx.client!.callTool({
      name: "ppal-update-track",
      arguments: { path: `t${sourceTrackIndex}`, name: "5678" },
    });
    await sleep(100);

    const sourceTrack = parseToolResult<{ id: string }>(
      await ctx.client!.callTool({
        name: "ppal-read-track",
        arguments: { path: `t${sourceTrackIndex}` },
      }),
    );

    const compId = await createEffect("Compressor");
    const sourceIds = (await readDevice(compId, ["options"])).options
      ?.sidechainSourceTrackIds as string[];

    expect(sourceIds).toContain(sourceTrack.id);

    await updateDevice(compId, {
      params: [{ name: "sidechainSourceTrackId", value: sourceTrack.id }],
    });

    expect(
      paramValue(
        await readDevice(compId, ["params"], "sidechainSourceTrackId"),
        "sidechainSourceTrackId",
      ),
    ).toBe(sourceTrack.id);
  });

  it("resolves a return-track sidechain source to its track id", async () => {
    // Return/master sources now resolve to a track id on read (they
    // previously read back as null). A return track only becomes a routable
    // sidechain source once it carries an audio-bearing device, so give it one.
    const created = parseToolResult<{ id: string; path: string }>(
      await ctx.client!.callTool({
        name: "ppal-create-track",
        arguments: { path: "rt+" },
      }),
    );

    await sleep(100);

    const returnTrackId = created.id;

    await createTestDevice(ctx.client!, "Reverb", created.path);

    const compId = await createEffect("Compressor");
    const sourceIds = (await readDevice(compId, ["options"])).options
      ?.sidechainSourceTrackIds as string[];

    expect(sourceIds).toContain(returnTrackId);

    await updateDevice(compId, {
      params: [{ name: "sidechainSourceTrackId", value: returnTrackId }],
    });

    expect(
      paramValue(
        await readDevice(compId, ["params"], "sidechainSourceTrackId"),
        "sidechainSourceTrackId",
      ),
    ).toBe(returnTrackId);
  });
});

describe("specialized devices: Hybrid Reverb", () => {
  it("exposes IR catalogs and round-trips category + file", async () => {
    const id = await createEffect("Hybrid Reverb");
    const { options } = await readDevice(id, ["options"]);

    expect((options!.irCategoryList as string[]).length).toBeGreaterThan(0);
    expect((options!.irFileList as string[]).length).toBeGreaterThan(0);

    await updateDevice(id, {
      params: [{ name: "irCategory", value: "Halls" }],
    });

    expect(
      paramValue(await readDevice(id, ["params"], "irCategory"), "irCategory"),
    ).toBe("Halls");

    // irFileList is scoped to the now-selected category; select its first file.
    const files = (await readDevice(id, ["options"])).options
      ?.irFileList as string[];
    const file = files[0]!;

    await updateDevice(id, { params: [{ name: "irFile", value: file }] });

    expect(
      paramValue(await readDevice(id, ["params"], "irFile"), "irFile"),
    ).toBe(file);
  });
});

describe("specialized devices: Meld", () => {
  it("round-trips polyphony pseudo-params", async () => {
    const id = await createInstrument("Meld");

    await updateDevice(id, {
      params: [
        { name: "monoPoly", value: "mono" },
        { name: "polyVoices", value: "4" },
        { name: "unisonVoices", value: "2" },
      ],
    });

    const after = await readDevice(id, ["params"]);

    expect(paramValue(after, "monoPoly")).toBe("mono");
    expect(paramValue(after, "polyVoices")).toBe(4);
    expect(paramValue(after, "unisonVoices")).toBe(2);
  });
});

describe("specialized devices: Simpler", () => {
  it("round-trips playback pseudo-params", async () => {
    const id = await createInstrument("Simpler");

    await updateDevice(id, {
      params: [
        { name: "playbackMode", value: "one-shot" },
        { name: "voices", value: "8" },
        { name: "retrigger", value: "false" },
      ],
    });

    const after = await readDevice(id, ["params"]);

    expect(paramValue(after, "playbackMode")).toBe("one-shot");
    expect(paramValue(after, "voices")).toBe(8);
    expect(paramValue(after, "retrigger")).toBe(false);
  });

  it('lists sample-editing actions via include: ["actions"]', async () => {
    const id = await createInstrument("Simpler");
    const { actions } = await readDevice(id, ["actions"]);

    expect((actions ?? []).map((a) => a.name)).toStrictEqual(
      expect.arrayContaining([
        "reverse",
        "crop",
        "warpDouble",
        "warpHalf",
        "warpAs",
      ]),
    );
    expect(actions?.find((a) => a.name === "warpAs")?.signature).toBe(
      "warpAs(beats)",
    );
  });

  it('include: ["sample"] returns the sample as a flat top-level field, not in params', async () => {
    const id = await createInstrument("Simpler");

    await updateDevice(id, {
      params: [{ name: "sample", value: SAMPLE_FILE }],
    });

    // Focused discovery view: just the sample file path as a top-level field
    // (ideal for scanning every pad's sample in a drum rack). No gainDb, and
    // no parameters[] at all.
    const sampleView = await readDevice(id, ["sample"]);

    expect(String(sampleView.sample)).toContain("sample.aiff");
    expect(sampleView).not.toHaveProperty("gainDb");
    expect(sampleView).not.toHaveProperty("parameters");
  });

  it('include: ["params"] returns sample (and gainDb) inside parameters[], not top-level', async () => {
    const id = await createInstrument("Simpler");

    // Two calls: the sample must be loaded before gain can be set on it.
    await updateDevice(id, {
      params: [{ name: "sample", value: SAMPLE_FILE }],
    });
    await updateDevice(id, { params: [{ name: "gainDb", value: "-6" }] });

    // Full params view: sample + gainDb appear as {name, value} entries, with
    // no flat top-level sample field.
    const paramsView = await readDevice(id, ["params"]);

    expect(String(paramValue(paramsView, "sample"))).toContain("sample.aiff");
    expect(paramValue(paramsView, "gainDb")).toBeCloseTo(-6, 0);
    expect(paramsView).not.toHaveProperty("sample");
  });

  it("says so when a sample write lands nowhere", async () => {
    const id = await createInstrument("Simpler");
    const missing = SAMPLE_FILE.replace("sample.aiff", "no-such-sample.aiff");

    // Absolute, so nothing refuses it up front — Live takes replace_sample,
    // finds no file, and loads nothing.
    const message = await failedSampleWrite(id, missing);

    // read-device omits an empty Simpler's sample too, so this error is the
    // only thing anywhere that says the write never landed.
    expect(message).toContain(
      'no param landed — "sample": written, but no value reads back',
    );
    expect(await readDevice(id, ["sample"])).not.toHaveProperty("sample");
  });

  it("says so when a sample write leaves the loaded sample in place", async () => {
    const id = await createInstrument("Simpler");
    const missing = SAMPLE_FILE.replace("sample.aiff", "no-such-sample.aiff");

    await updateDevice(id, {
      params: [{ name: "sample", value: SAMPLE_FILE }],
    });
    await sleep(100);

    const message = await failedSampleWrite(id, missing);

    // A loaded sample gives the read-back a path to report, and reporting it
    // as the value would read as a write that landed — the caller would only
    // notice by diffing it against the path it sent.
    expect(message).toContain('no param landed — "sample": not loaded');
    expect(message).toContain("sample.aiff");
    // The sample it could not replace is still loaded.
    expect(String((await readDevice(id, ["sample"])).sample)).toContain(
      "sample.aiff",
    );
  });

  it("reports a sample reloaded from its own path as a value", async () => {
    const id = await createInstrument("Simpler");

    await updateDevice(id, {
      params: [{ name: "sample", value: SAMPLE_FILE }],
    });
    await sleep(100);

    // Rewriting the path already loaded leaves the read-back where it was, so
    // only the path the call asked for tells this apart from a write that
    // never landed — which means Live has to report the path it was handed.
    const params = await writeSample(id, SAMPLE_FILE);

    expect(params).toStrictEqual([
      { name: "sample", value: SAMPLE_FILE_REPORTED },
    ]);
  });

  // Live resolves the ".." before it reports the path.
  it.runIf(process.platform === "win32")(
    "reports a sample reloaded through a '..' folder as a value",
    async () => {
      const id = await createInstrument("Simpler");

      await writeSample(id, SAMPLE_FILE);

      expect(
        await writeSample(
          id,
          SAMPLE_FILE.replace("sample.aiff", "..\\samples\\sample.aiff"),
        ),
      ).toStrictEqual([{ name: "sample", value: SAMPLE_FILE_REPORTED }]);
    },
  );

  it('include: ["*"] emits both the top-level sample field and the sample param entry', async () => {
    const id = await createInstrument("Simpler");

    await updateDevice(id, {
      params: [{ name: "sample", value: SAMPLE_FILE }],
    });

    // "*" requests both params and sample includes; they are independent, so
    // the flat top-level sample and the sample param entry both appear.
    const allView = await readDevice(id, ["*"]);

    expect(String(allView.sample)).toContain("sample.aiff");
    expect(String(paramValue(allView, "sample"))).toContain("sample.aiff");
  });
});

describe("specialized devices: EQ Eight", () => {
  it("round-trips globalMode and oversample", async () => {
    const id = await createEffect("EQ Eight");

    await updateDevice(id, {
      params: [
        { name: "globalMode", value: "M/S" },
        { name: "oversample", value: "false" },
      ],
    });

    const after = await readDevice(id, ["params"], "global");

    expect(paramValue(after, "globalMode")).toBe("M/S");

    const full = await readDevice(id, ["params"], "oversample");

    expect(paramValue(full, "oversample")).toBe(false);
  });
});

describe("specialized devices: Roar", () => {
  it("round-trips routingMode/envListen and guards the routing_mode catalog", async () => {
    await setConfig({ liveApiEnabled: true });
    await sleep(50);

    const id = await createEffect("Roar");

    await updateDevice(id, {
      params: [
        { name: "routingMode", value: "parallel" },
        { name: "envListen", value: "true" },
      ],
    });

    const after = await readDevice(id, ["params"]);

    expect(paramValue(after, "routingMode")).toBe("parallel");
    expect(paramValue(after, "envListen")).toBe(true);

    // Roar exposes a read-only routing_mode_list, so unlike Drift this guard is
    // non-circular: assert (a) the write landed at the expected raw index and
    // (b) our hardcoded ROUTING_MODES order matches Live's authoritative catalog
    // (lowercased/hyphenated), so a future Live reorder is caught. Read the list
    // with the raw `get` op — `getProperty` returns only its first element.
    // Verified vs Live 12.4 2026-05-25.
    const raw = parseToolResult<{ results: unknown[] }>(
      await ctx.client!.callTool({
        name: "ppal-live-api",
        arguments: {
          path: `id ${id}`,
          operations: [
            { type: "get-property", property: "routing_mode_index" },
            { type: "get", property: "routing_mode_list" },
          ],
        },
      }),
    );

    expect(raw.results[0]).toBe(2);

    const catalog = (raw.results[1] as string[]).map((label) =>
      label.toLowerCase().replace(/ /g, "-"),
    );

    expect(catalog).toStrictEqual([
      "single",
      "serial",
      "parallel",
      "multi-band",
      "mid-side",
      "feedback",
      "delay",
    ]);
  });
});

describe("specialized devices: Spectral Resonator", () => {
  it("round-trips mode/pitch/polyphony pseudo-params", async () => {
    const id = await createEffect("Spectral Resonator");

    await updateDevice(id, {
      params: [
        { name: "modMode", value: "Chorus" },
        { name: "pitchMode", value: "MIDI Note" },
        { name: "polyphony", value: "4" },
      ],
    });

    const after = await readDevice(id, ["params"]);

    expect(paramValue(after, "modMode")).toBe("Chorus");
    expect(paramValue(after, "pitchMode")).toBe("MIDI Note");
    expect(paramValue(after, "polyphony")).toBe(4);
  });
});

describe("specialized devices: modulation-rate effects (inactiveWhen)", () => {
  // Auto Filter / Auto Pan-Tremolo / Phaser-Flanger each expose several
  // mutually-exclusive rate params (Hz / ms / synced note value / count-of-16ths)
  // and a mode enum picks which one applies — but Live leaves them ALL active in
  // `state`. These specs mark the non-applicable ones state:"inactive" per mode
  // so the LLM can tell which rate is in effect. This round-trips each mode
  // against real Live and asserts exactly one rate param stays active; a Live
  // enum reorder or a renamed param would break it (the unit tests can't, since
  // they run the same hardcoded mappings against mocks). See
  // dev/live-api/specialized-devices/README.md.

  /**
   * Assert that, of the mutually-exclusive `group`, only `active` has no `state`
   * and every other is marked inactive.
   * @param device - read-device result (param-values)
   * @param group - the mutually-exclusive rate params
   * @param active - the one param expected active
   */
  function expectOnlyActive(
    device: ReadDeviceResult,
    group: string[],
    active: string,
  ): void {
    for (const name of group) {
      const entry = device.parameters?.find((p) => p.name === name);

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
    await updateDevice(id, { params: [{ name: controller, value: mode }] });

    return readDevice(id, ["param-values"]);
  }

  // Both name the 16th mode differently, but share the rate params.
  it.each([
    ["Auto Filter", "Sixteenth"],
    ["Auto Pan-Tremolo", "16th"],
  ])(
    "%s: LFO Mode gates LFO Freq/Time/Synced/16th",
    async (name, sixteenth) => {
      const id = await createEffect(name);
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
        const device = await setModeAndRead(id, "LFO Mode", mode);

        expectOnlyActive(device, group, active);
      }
    },
  );

  it("Phaser-Flanger: each LFO Sync toggle gates its Hz vs synced rate", async () => {
    const id = await createEffect("Phaser-Flanger");

    // Opposite toggles on the two independent sections prove they don't
    // interfere: Off → Hz freq active, On → synced rate active.
    await updateDevice(id, {
      params: [
        { name: "LFO 1 Sync", value: "Off" },
        { name: "LFO 2 Sync", value: "On" },
      ],
    });

    const offOn = await readDevice(id, ["param-values"]);

    expectOnlyActive(offOn, ["LFO 1 Freq", "LFO 1 Synced"], "LFO 1 Freq");
    expectOnlyActive(offOn, ["LFO 2 Freq", "LFO 2 Synced"], "LFO 2 Synced");

    await updateDevice(id, {
      params: [
        { name: "LFO 1 Sync", value: "On" },
        { name: "LFO 2 Sync", value: "Off" },
      ],
    });

    const onOff = await readDevice(id, ["param-values"]);

    expectOnlyActive(onOff, ["LFO 1 Freq", "LFO 1 Synced"], "LFO 1 Synced");
    expectOnlyActive(onOff, ["LFO 2 Freq", "LFO 2 Synced"], "LFO 2 Freq");
  });
});
