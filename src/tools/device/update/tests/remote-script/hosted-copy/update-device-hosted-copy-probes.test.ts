// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// What a copy asks the wrapper bus: the target's slots once, from the copy's
// own check; nothing more when the copy is refused or the target isn't a
// wrapper. The write that follows reads them once more, for slot automation.

import { beforeEach, describe, expect, it } from "vitest";
import { clearMockRegistry } from "#src/test/mocks/mock-registry.ts";
import { installWrapper } from "#src/tools/device/tests/helpers/plugin-host-wrapper-fixtures.ts";
import { registerCopyDevice } from "../../../helpers/params/tests/copy-params-test-helpers.ts";
import {
  MIX_90,
  WRAPPER,
  registerTarget,
  serum,
  update,
} from "./update-device-hosted-copy-test-helpers.ts";

/**
 * @param heard - The requests the bus heard
 * @param op - A request kind
 * @param deviceId - The device it was for, when it matters
 * @returns How many of that kind were sent
 */
function count(
  heard: Array<Record<string, unknown>>,
  op: string,
  deviceId?: string,
): number {
  return heard.filter(
    (request) =>
      request.op === op && (deviceId == null || request.deviceId === deviceId),
  ).length;
}

describe("updateDevice hosted plug-in, what a copy asks the wrapper", () => {
  beforeEach(() => {
    clearMockRegistry();
    registerCopyDevice("101", WRAPPER);
  });

  it("reads the target's slots for the copy and for the write, and the source's once", async () => {
    const heard = installWrapper(serum({ "102": registerTarget() }));

    await update({ id: "102", copyParamsFrom: "101", params: MIX_90 });

    expect(count(heard, "slots", "102")).toBe(2);
    expect(count(heard, "slots", "101")).toBe(1);
  });

  it("reads slots only for the write when the source is the target", async () => {
    const heard = installWrapper(serum({ "102": registerTarget() }));

    await update({ id: "102", copyParamsFrom: "102", params: MIX_90 }).catch(
      () => undefined,
    );

    expect(count(heard, "slots")).toBe(1);
  });

  it("reads slots only for the write when the types differ", async () => {
    registerCopyDevice("103", {
      slot: 2,
      className: "Compressor2Device",
      params: [{ name: "Threshold", value: 0.5 }],
    });

    const heard = installWrapper(serum({ "102": registerTarget() }));

    await update({ id: "102", copyParamsFrom: "103", params: MIX_90 }).catch(
      () => undefined,
    );

    expect(count(heard, "slots")).toBe(1);
  });

  it("asks a Max device that isn't a wrapper only what it did before", async () => {
    clearMockRegistry();

    const spec = {
      className: "MxDeviceAudioEffect",
      displayName: "LFO",
      params: [{ name: "Cutoff", value: 0.5 }],
    };

    registerCopyDevice("101", spec);
    registerCopyDevice("102", { ...spec, slot: 1 });

    // No wrapper answers.
    const heard = installWrapper({});

    await update({
      id: "102",
      copyParamsFrom: "101",
      params: [{ name: "Cutoff", value: "0.7" }],
    });

    // One to find the target isn't a wrapper before writing its params, and
    // one for each device when the copy checks them.
    expect(heard.map((request) => request.op)).toStrictEqual([
      "info",
      "info",
      "info",
    ]);
  });
});
