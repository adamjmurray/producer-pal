// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

/**
 * E2E tests for how a pad `sample` write addresses its target.
 *
 * A sample belongs to one layer, so a stacked pad has to say which. Writing
 * "the pad" used to load the first layer silently, and under `force` that
 * replaces an instrument the caller never named. A `dN` is accepted but checked
 * against the instrument the search found, so an index written out of habit
 * can't look honored when it named something else.
 *
 * The pad is also addressable directly — by its own path, or by its
 * instrument's — and read-device prints both, so all three spellings have to
 * say the same thing about the same write.
 *
 * Run with: npm run e2e:mcp -- ppal-update-device-pad-sample-addressing
 */
import { describe, expect, it } from "vitest";
import {
  DRUM_LOOP_FILE,
  KICK_FILE,
  createTestDeviceAt,
  parseToolResult,
  setupMcpTestContext,
  sleep,
} from "../../../mcp-test-helpers.ts";
import {
  callOrRefusal,
  type ParamEntryResult,
} from "../../helpers/racks-test-helpers.ts";
import {
  createLayeredPad,
  createTrackWithDrumRack,
  readDrumPad,
} from "../drum-pad-test-helpers.ts";
import {
  DRUM_LOOP_FILE_REPORTED,
  KICK_FILE_REPORTED,
  LIVE_12_3,
} from "../../../e2e-test-set.ts";

const ctx = setupMcpTestContext();

/**
 * Write a sample through the rack's path-prefixed param form.
 * @param rackPath - The Drum Rack's path
 * @param prefix - The pad prefix, as the caller spells it (e.g. "pD1/c1")
 * @param value - Absolute path of the sample to load
 * @returns The `params` the result reports, and the warnings the write produced
 */
function writeSample(
  rackPath: string,
  prefix: string,
  value: string,
): Promise<SampleWriteResult> {
  return updateParams({
    path: rackPath,
    params: [{ name: `${prefix}/sample`, value }],
  });
}

/** What a `sample` write reports: one entry per param, plus any warnings. A
 * write whose every param failed is refused instead, naming each one. */
interface SampleWriteResult {
  params: ParamEntryResult[];
  refusal?: string;
  warnings: string[];
}

/**
 * Send one update-device call and read back the `params` it reports.
 * @param args - The tool arguments
 * @returns The `params` the result reports, and the warnings the write produced
 */
async function updateParams(
  args: Record<string, unknown>,
): Promise<SampleWriteResult> {
  const { data, refusal, warnings } = await callOrRefusal(
    ctx.client!,
    "ppal-update-device",
    args,
  );

  await sleep(200);

  return {
    params: (data.params as ParamEntryResult[]) ?? [],
    ...(refusal == null ? {} : { refusal }),
    warnings,
  };
}

/**
 * Read the sample loaded on one layer's instrument.
 * @param path - Path to the instrument (e.g. "t3/d0/pD1/c1/d0")
 * @returns The sample's file path, or undefined when none is loaded
 */
async function sampleAt(path: string): Promise<string | undefined> {
  return parseToolResult<{ sample?: string }>(
    await ctx.client!.callTool({
      name: "ppal-read-device",
      arguments: { path, include: ["sample"] },
    }),
  ).sample;
}

/**
 * Assert pad F1 holds exactly one device, a Simpler, and read its sample.
 * @param rackPath - The Drum Rack's path
 * @returns The Simpler's sample file path, or undefined when none is loaded
 */
async function sampleOfOnlySimplerOnPadF1(
  rackPath: string,
): Promise<string | undefined> {
  const devices = (await readDrumPad(ctx.client!, `${rackPath}/pF1`))
    .chains?.[0]?.devices;

  expect(devices).toHaveLength(1);
  expect(devices?.[0]?.type).toContain("Simpler");

  return sampleAt(`${rackPath}/pF1/c0/d0`);
}

/**
 * The samples loaded on both layers of the D1 pad.
 * @param rackPath - The Drum Rack's path
 * @returns The two samples, in layer order
 */
function layerSamples(rackPath: string): Promise<Array<string | undefined>> {
  return Promise.all([
    sampleAt(`${rackPath}/pD1/c0/d0`),
    sampleAt(`${rackPath}/pD1/c1/d0`),
  ]);
}

/**
 * Write a sample by addressing the pad, one of its layers, or a device on it —
 * the spellings read-device hands back, rather than the rack's param-name
 * shortcut.
 * @param path - What the call addresses
 * @param value - Absolute path of the sample to load
 * @param force - Whether to pass force:true
 * @returns The `params` the result reports, and the warnings the write produced
 */
function writeSampleByPath(
  path: string,
  value: string,
  force = false,
): Promise<SampleWriteResult> {
  return updateParams({
    path,
    params: [{ name: "sample", value }],
    ...(force && { force: true }),
  });
}

describe("a pad holding several layers", () => {
  it("skips a write that names no layer, and lists the ones to name", async () => {
    const { rackPath } = await createLayeredPad(ctx.client!);
    const before = await layerSamples(rackPath);

    const { refusal, warnings } = await writeSample(
      rackPath,
      "pD1",
      DRUM_LOOP_FILE,
    );
    const reason = refusal ?? "";

    expect(refusal).toContain('"pD1/sample": ');
    expect(refusal).toMatch(/no param landed — /);
    expect(reason).toContain("sample write SKIPPED");
    expect(reason).toContain("2 layers");
    // The retries are param names relative to the rack — what the caller
    // re-sends — not the pad's full path.
    expect(reason).toContain('"pD1/c0/sample"');
    expect(reason).toContain('"pD1/c1/sample"');
    expect(warnings).toStrictEqual([]);

    expect(await layerSamples(rackPath)).toStrictEqual(before);
  });

  // A device index names no layer, so it settles nothing here.
  it("skips a write that names only a device index", async () => {
    const { rackPath } = await createLayeredPad(ctx.client!);

    const { refusal, warnings } = await writeSample(
      rackPath,
      "pD1/d0",
      DRUM_LOOP_FILE,
    );

    expect(refusal).toMatch(/no param landed — /);
    expect(refusal).toContain("2 layers");
    expect(warnings).toStrictEqual([]);
  });

  it.skipIf(LIVE_12_3)(
    "writes the named layer and leaves the other alone",
    async () => {
      const { rackPath } = await createLayeredPad(ctx.client!);
      const untouched = await sampleAt(`${rackPath}/pD1/c0/d0`);

      const { params, warnings } = await writeSample(
        rackPath,
        "pD1/c1",
        DRUM_LOOP_FILE,
      );

      expect(warnings).toStrictEqual([]);
      expect(params).toStrictEqual([
        { name: "pD1/c1/sample", value: DRUM_LOOP_FILE_REPORTED },
      ]);
      expect(await sampleAt(`${rackPath}/pD1/c1/d0`)).toBe(
        DRUM_LOOP_FILE_REPORTED,
      );
      expect(await sampleAt(`${rackPath}/pD1/c0/d0`)).toBe(untouched);
    },
  );
});

describe("a device index that is not the pad's instrument", () => {
  // Live sorts MIDI effects ahead of the instrument, so a `d0` written out of
  // habit names the effect on any pad holding one.
  it("skips the write and points at the form that finds the instrument", async () => {
    const { rackPath } = await createLayeredPad(ctx.client!);

    await createTestDeviceAt(ctx.client!, "Arpeggiator", `${rackPath}/pC1/c0`);

    const loaded = await sampleAt(`${rackPath}/pC1/c0/d1`);
    const { refusal, warnings } = await writeSample(
      rackPath,
      "pC1/d0",
      DRUM_LOOP_FILE,
    );
    const reason = refusal ?? "";

    expect(refusal).toMatch(/no param landed — /);
    expect(reason).toContain("d0 is not its instrument, which is at d1");
    expect(reason).toContain('"pC1/sample"');
    expect(warnings).toStrictEqual([]);
    expect(await sampleAt(`${rackPath}/pC1/c0/d1`)).toBe(loaded);
  });

  it.skipIf(LIVE_12_3)(
    "writes when the index does name the instrument",
    async () => {
      const { rackPath } = await createLayeredPad(ctx.client!);

      await createTestDeviceAt(
        ctx.client!,
        "Arpeggiator",
        `${rackPath}/pC1/c0`,
      );

      const { params, warnings } = await writeSample(
        rackPath,
        "pC1/d1",
        KICK_FILE,
      );

      expect(warnings).toStrictEqual([]);
      expect(params).toStrictEqual([
        { name: "pC1/d1/sample", value: KICK_FILE_REPORTED },
      ]);
      expect(await sampleAt(`${rackPath}/pC1/c0/d1`)).toBe(KICK_FILE_REPORTED);
    },
  );
});

describe("a sample addressed by the pad's own path", () => {
  it.skipIf(LIVE_12_3)(
    "loads it onto the pad the path names, and reports what landed",
    async () => {
      const { rackPath } = await createLayeredPad(ctx.client!);

      const { params, warnings } = await writeSampleByPath(
        `${rackPath}/pC1`,
        DRUM_LOOP_FILE,
      );

      expect(warnings).toStrictEqual([]);
      expect(params).toStrictEqual([
        { name: "sample", value: DRUM_LOOP_FILE_REPORTED },
      ]);
      expect(await sampleAt(`${rackPath}/pC1/c0/d0`)).toBe(
        DRUM_LOOP_FILE_REPORTED,
      );
    },
  );

  it.skipIf(LIVE_12_3)(
    "writes the layer a chain path names and leaves the other alone",
    async () => {
      const { rackPath } = await createLayeredPad(ctx.client!);
      const untouched = await sampleAt(`${rackPath}/pD1/c0/d0`);

      const { warnings } = await writeSampleByPath(
        `${rackPath}/pD1/c1`,
        DRUM_LOOP_FILE,
      );

      expect(warnings).toStrictEqual([]);
      expect(await sampleAt(`${rackPath}/pD1/c1/d0`)).toBe(
        DRUM_LOOP_FILE_REPORTED,
      );
      expect(await sampleAt(`${rackPath}/pD1/c0/d0`)).toBe(untouched);
    },
  );

  // Same ambiguity the rack's "pD1/sample" shortcut refuses, and force must not
  // get past it: which layer to replace is exactly what nobody has said.
  it("skips a stacked pad, naming the layer paths in the entry", async () => {
    const { rackPath } = await createLayeredPad(ctx.client!);
    const before = await layerSamples(rackPath);

    const { refusal, warnings } = await writeSampleByPath(
      `${rackPath}/pD1`,
      DRUM_LOOP_FILE,
      true,
    );

    expect(refusal).toContain('"sample": ');
    expect(refusal).toMatch(/no param landed — /);
    expect(refusal).toContain("2 layers");
    expect(refusal).toContain(`"${rackPath}/pD1/c0"`);
    expect(refusal).toContain(`"${rackPath}/pD1/c1"`);
    expect(warnings).toStrictEqual([]);
    expect(await layerSamples(rackPath)).toStrictEqual(before);
  });

  it.skipIf(LIVE_12_3)(
    "creates the Simpler on a pad that holds only a MIDI effect",
    async () => {
      const { rackPath } = await createLayeredPad(ctx.client!);

      await createTestDeviceAt(
        ctx.client!,
        "Arpeggiator",
        `${rackPath}/pE1/c0`,
      );

      const { params, warnings } = await writeSampleByPath(
        `${rackPath}/pE1`,
        KICK_FILE,
      );

      expect(warnings).toStrictEqual([]);
      expect(params).toStrictEqual([
        { name: "sample", value: KICK_FILE_REPORTED },
      ]);
    },
  );

  // An empty pad has no chain to write to, and used to answer "Live ignores
  // writes to an empty pad" — where the rack's shortcut made the chain instead.
  it.skipIf(LIVE_12_3)(
    "makes the chain and the Simpler on an empty pad",
    async () => {
      const { rackPath } = await createLayeredPad(ctx.client!);

      expect(
        (await readDrumPad(ctx.client!, `${rackPath}/pF1`)).chains ?? [],
      ).toHaveLength(0);

      const { params, warnings } = await writeSampleByPath(
        `${rackPath}/pF1`,
        KICK_FILE,
      );

      expect(warnings).toStrictEqual([]);
      expect(params).toStrictEqual([
        { name: "sample", value: KICK_FILE_REPORTED },
      ]);

      expect(await sampleOfOnlySimplerOnPadF1(rackPath)).toBe(
        KICK_FILE_REPORTED,
      );
    },
  );
});

describe("a sample addressed by the device's own path", () => {
  // The path read-device prints for a pad's instrument. It used to answer
  // "param not found", which reads as a misspelling.
  it("says the instrument's sample can't be set, and names the pad call that can", async () => {
    const { rackPath } = await createLayeredPad(ctx.client!);
    const operator = await createTestDeviceAt(
      ctx.client!,
      "Operator",
      `${rackPath}/pE1/c0`,
    );

    const { refusal, warnings } = await writeSampleByPath(
      operator,
      KICK_FILE,
      true,
    );
    const reason = refusal ?? "";

    expect(refusal).toContain('"sample": ');
    expect(reason).toContain("whose sample the Live API can't set");
    expect(reason).toContain(`path:"${rackPath}"`);
    expect(reason).toContain('params:[{name:"pE1/c0/sample"');
    expect(reason).toContain("ask the user first");
    // The redirect must not hand back a ready-to-run destructive call: the pad
    // call it names hits the swap guard, which is where force is offered.
    expect(reason).not.toContain("force:true");
    expect(refusal).toMatch(/no param landed — /);
    expect(warnings).toStrictEqual([]);

    // A device path never creates or replaces a device — not even under force.
    const devices = (await readDrumPad(ctx.client!, `${rackPath}/pE1`))
      .chains?.[0]?.devices;

    expect(devices).toHaveLength(1);
    expect(devices?.[0]?.type).toContain("Operator");
  });

  it("does not promise to replace a device that is not the pad's instrument", async () => {
    const { rackPath } = await createLayeredPad(ctx.client!);
    const arp = await createTestDeviceAt(
      ctx.client!,
      "Arpeggiator",
      `${rackPath}/pC1/c0`,
    );

    const reason = (await writeSampleByPath(arp, KICK_FILE)).refusal ?? "";

    expect(reason).toContain("belongs to its instrument");
    expect(reason).toContain(`path:"${rackPath}"`);
    expect(reason).not.toContain("force:true");
  });
});

// What the call made stays when the sample then fails, so the entry says so.
describe("a sample that doesn't load on an empty pad", () => {
  const missing = "/Library/producer-pal-missing-sample.wav";

  for (const [what, value, why] of [
    [
      "no file at the path",
      missing,
      LIVE_12_3
        ? "'sample' requires Live 12.4 or later"
        : "written, but no value reads back",
    ],
    [
      "a relative path",
      "kick.wav",
      `'sample' must be an absolute file path (got "kick.wav")`,
    ],
  ] as const) {
    it(`leaves the new Simpler for ${what}, and the entry says so`, async () => {
      const { rackPath } = await createTrackWithDrumRack(ctx.client!);

      const { params, refusal } = await writeSample(rackPath, "pF1", value);

      expect(refusal).toBeUndefined();
      expect(params).toStrictEqual([
        {
          name: "pF1/sample",
          ok: false,
          detail: `${why}; left an empty Simpler on pad ${rackPath}/pF1`,
        },
      ]);

      expect(await sampleOfOnlySimplerOnPadF1(rackPath)).toBeUndefined();
    });
  }
});
