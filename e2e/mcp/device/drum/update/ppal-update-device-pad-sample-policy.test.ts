// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

/**
 * E2E tests for the drum pad sample-write policy. Uses: racks-test, whose Kit
 * has a Drum Sampler on pAb1, a Sampler on pA1, and a multi-sample Simpler on
 * pBb1. See e2e/live-sets/specs/racks-test-spec.md.
 *
 * The policy is uniform: the write targets the pad's *instrument*, wherever it
 * sits in the chain, and `force` replaces it whenever the Live API can't set its
 * sample, once a skip has warned about the pad. Only a single-sample Simpler is
 * written in place.
 *
 * Run with: npm run e2e:mcp -- ppal-update-device-pad-sample-policy
 */
import { describe, expect, it } from "vitest";
import {
  createTestDeviceAt,
  KICK_FILE,
  parseToolResult,
  setupMcpTestContext,
} from "../../../mcp-test-helpers.ts";
import { RACKS_TEST_PATH } from "../../../e2e-test-set.ts";
import {
  callOrRefusal,
  type DeviceInfo,
  KIT,
  type ParamEntryResult,
  readKitPads,
} from "../../helpers/racks-test-helpers.ts";

// Not `once: true`: the force cases destroy the pad's instrument, so each test
// needs the Set reloaded from disk. The reload also clears the device's record
// of which pads a skip has warned about.
const ctx = setupMcpTestContext({ liveSetPath: RACKS_TEST_PATH });

/**
 * Write a sample onto a pad through the rack's path-prefixed param form.
 * @param padNote - Pad note segment (e.g. "pAb1")
 * @param force - Whether to pass force:true
 * @returns The `params` and `detail` the result reports, or the refusal when
 * the write landed nowhere, and the warnings the write produced
 */
async function writeSample(
  padNote: string,
  force = false,
): Promise<{
  params: ParamEntryResult[];
  detail?: string;
  refusal?: string;
  warnings: string[];
}> {
  const { data, refusal, warnings } = await callOrRefusal(
    ctx.client!,
    "ppal-update-device",
    {
      path: KIT,
      params: [{ name: `${padNote}/sample`, value: KICK_FILE }],
      ...(force && { force: true }),
    },
  );

  return {
    params: (data.params as ParamEntryResult[]) ?? [],
    detail: data.detail as string | undefined,
    ...(refusal == null ? {} : { refusal }),
    warnings,
  };
}

/**
 * Read the devices sitting on a pad.
 * @param padName - The pad's name
 * @returns The pad's devices, in chain order
 */
async function padDevices(padName: string): Promise<DeviceInfo[]> {
  const kit = await readKitPads(ctx.client!);

  return (
    kit.drumPads?.find((p) => p.name === padName)?.chains?.[0]?.devices ?? []
  );
}

/**
 * Expect a pad's instrument to be of a type.
 * @param padName - The pad's name
 * @param type - Substring the instrument's type contains
 */
async function expectPadInstrument(
  padName: string,
  type: string,
): Promise<void> {
  expect((await padDevices(padName))[0]?.type).toContain(type);
}

/**
 * Write a sample onto pAb1 with force, once a skip has warned about the pad,
 * and expect the instrument's settings to be reported gone.
 */
async function forceAfterSkip(): Promise<void> {
  const { detail } = await writeSample("pAb1", true);

  expect(detail).toContain(
    "settings are gone; any automation on the old device is gone",
  );
}

/**
 * The two halves of the policy for a pad whose instrument can't take a sample:
 * skipped with a warning by default, replaced with a Simpler under force.
 * @param pad - Pad note segment (e.g. "pAb1")
 * @param padName - The pad's name, for reading it back
 * @param held - How the warning names the instrument
 * @param instrumentType - Substring the untouched instrument's type contains
 */
function padSwapTests(
  pad: string,
  padName: string,
  held: string,
  instrumentType: string,
): void {
  it("refuses the write, leaving the instrument alone", async () => {
    const { refusal, warnings } = await writeSample(pad);

    // It was all the call asked, so the call fails naming the param. The
    // message is also where the model learns force:true exists.
    expect(refusal).toMatch(/no param landed — /);
    expect(refusal).toContain(`"${pad}/sample": sample write SKIPPED`);
    expect(refusal).toContain(held);
    expect(refusal).toContain("force:true");
    expect(warnings).toStrictEqual([]);

    expect((await padDevices(padName))[0]?.type).toContain(instrumentType);
  });

  it("replaces it with a Simpler under force, and says what was lost", async () => {
    await writeSample(pad);

    const { detail, warnings } = await writeSample(pad, true);

    // The swap is destructive, so the target's own entry says what it cost.
    expect(detail).toContain("force:true");
    expect(detail).toContain(
      "settings are gone; any automation on the old device is gone",
    );
    expect(warnings).toStrictEqual([]);

    const devices = await padDevices(padName);

    expect(devices).toHaveLength(1);
    expect(devices[0]?.type).toContain("Simpler");
  });
}

// Each pad is a different reason the Live API can't set the sample, and all
// three resolve the same way. Baked into the Set because none of them — least of
// all multi-sample mode — can be built through the Live API.
describe("sample writes onto a pad whose instrument can't take one", () => {
  describe("Drum Sampler", () => {
    padSwapTests("pAb1", "Drum Sampler", "a Drum Sampler", "Drum Sampler");
  });

  describe("Sampler", () => {
    padSwapTests("pA1", "Sampler", "a Sampler", "Sampler");
  });

  describe("Simpler in multi-sample mode", () => {
    padSwapTests(
      "pBb1",
      "Multi-Simpler",
      "a Simpler in multi-sample mode",
      "Simpler",
    );
  });
});

describe("force before any skip has warned about the pad", () => {
  it("is ignored and the instrument survives, then works after the skip it caused", async () => {
    const ignored = await writeSample("pAb1", true);

    expect(ignored.refusal).toContain(
      "force:true ignored — nothing had warned about this yet. sample write SKIPPED on pad",
    );
    expect(ignored.warnings).toStrictEqual([]);
    await expectPadInstrument("Drum Sampler", "Drum Sampler");

    // That skip warned about the pad, so force now replaces the instrument.
    await forceAfterSkip();
    await expectPadInstrument("Drum Sampler", "Simpler");
  });
});

describe("a skip that no longer matches the pad", () => {
  const IGNORED =
    "force:true ignored — nothing had warned about this yet. sample write SKIPPED on pad";

  it("does not unlock force after the instrument was replaced", async () => {
    await writeSample("pAb1");

    await ctx.client!.callTool({
      name: "ppal-delete",
      arguments: { type: "device", path: `${KIT}/pAb1/c0/d0` },
    });
    await createTestDeviceAt(ctx.client!, "Drum Sampler", `${KIT}/pAb1/c0`);

    const ignored = await writeSample("pAb1", true);

    expect(ignored.refusal).toContain(IGNORED);
    await expectPadInstrument("Drum Sampler", "Drum Sampler");

    // That skip warned about the new instrument, so force now replaces it.
    await forceAfterSkip();
    await expectPadInstrument("Drum Sampler", "Simpler");
  });

  it("does not let two spellings of one pad in a call unlock each other", async () => {
    const { refusal } = await callOrRefusal(ctx.client!, "ppal-update-device", {
      path: KIT,
      params: [
        { name: "pAb1/sample", value: KICK_FILE },
        { name: "pAb1/c0/sample", value: KICK_FILE },
      ],
      force: true,
    });

    expect(refusal).toContain(IGNORED);
    await expectPadInstrument("Drum Sampler", "Drum Sampler");

    // The call warned, so force in the next call replaces the instrument.
    await forceAfterSkip();
  });
});

describe("a MIDI effect in front of the pad's instrument", () => {
  // Live keeps a chain sorted by device type, so a pad with any MIDI effect on
  // it has its instrument at d1, not d0. Resolving by index instead of by type
  // made every such pad unwritable — and under force would have deleted the
  // MIDI effect while leaving the instrument untouched.
  it("writes the sample to the instrument and leaves the MIDI effect in place", async () => {
    const arp = await createTestDeviceAt(
      ctx.client!,
      "Arpeggiator",
      `${KIT}/pC1/c0`,
    );

    // The result echoes the pad spelling the call used, so this is the same
    // device as `<kit>/c0/d0`. What matters is the d0: the Arpeggiator went
    // in ahead of the instrument.
    expect(arp).toBe(`${KIT}/pC1/c0/d0`);

    const { warnings } = await writeSample("pC1");

    expect(warnings).toStrictEqual([]);

    const devices = await padDevices("Kick");

    expect(devices).toHaveLength(2);
    expect(devices[0]?.type).toContain("Arpeggiator");
    expect(devices[1]?.type).toContain("Simpler");
  });

  it("replaces the instrument under force, not the MIDI effect", async () => {
    await createTestDeviceAt(ctx.client!, "Arpeggiator", `${KIT}/pAb1/c0`);

    await writeSample("pAb1");
    await writeSample("pAb1", true);

    const devices = await padDevices("Drum Sampler");

    expect(devices).toHaveLength(2);
    expect(devices[0]?.type).toContain("Arpeggiator");
    expect(devices[1]?.type).toContain("Simpler");
  });
});

describe("a device a later target's forced swap deletes", () => {
  // The deleted device has no address after the call, so its entry keeps the
  // one it had and says it is gone.
  it("keeps its path from before the call and says it no longer exists", async () => {
    await writeSample("pAb1");

    const result = await ctx.client!.callTool({
      name: "ppal-update-device",
      arguments: {
        path: `${KIT}/pAb1/c0/d0,${KIT}/pAb1`,
        name: "Swapped",
        params: [{ name: "sample", value: KICK_FILE }],
        force: true,
      },
    });
    const [deleted, pad] =
      parseToolResult<Array<{ path?: string; detail?: string }>>(result);

    expect(deleted?.path).toMatch(/\/d0$/);
    expect(deleted?.detail).toContain(
      "no longer exists: a later target in this call replaced it",
    );
    expect(pad?.detail).toContain("force:true");
  });
});
