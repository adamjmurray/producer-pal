// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// Which params a copy counts as changed, how they pair up when the two devices
// list them differently, and what the copy tells the target's entry it landed.
// Called directly, since the entry's own report doesn't show every one.

import { beforeEach, describe, expect, it } from "vitest";
import "#src/live-api-adapter/live-api-extensions.ts";
import { copyDeviceParams } from "#src/tools/device/update/helpers/params/copy-device-params.ts";
import { mockNonExistentObjects } from "#src/tools/device/update/tests/update-device-test-helpers.ts";
import { newTargetNotes } from "#src/tools/shared/helpers/target-notes.ts";
import {
  type ParamSpec,
  registerCopyDevice,
  valuesOf,
} from "./copy-params-test-helpers.ts";

/**
 * Register a source (101) and target (102) Compressor and copy 101 onto 102.
 * @param source - The source's params
 * @param target - The target's params
 * @returns What the copy reported, the target, and the phrases that landed
 */
function copy(source: ParamSpec[], target: ParamSpec[]) {
  registerCopyDevice("101", { params: source });
  const registered = registerCopyDevice("102", { slot: 1, params: target });
  const landed: string[] = [];
  const copied = copyDeviceParams(
    LiveAPI.from("id 102"),
    "101",
    newTargetNotes((phrase) => landed.push(phrase)),
  );

  return { copied, registered, landed };
}

describe("copyDeviceParams — which params changed", () => {
  beforeEach(() => {
    mockNonExistentObjects();
  });

  it("counts a copy that changed a param as landed", () => {
    const { copied, landed } = copy(
      [{ name: "Threshold", value: 0.75 }],
      [{ name: "Threshold", value: 0.25 }],
    );

    expect(copied).toStrictEqual({ params: 1 });
    expect(landed).toStrictEqual(["copyParamsFrom"]);
  });

  it("counts nothing as landed when every param already matches", () => {
    const { copied, landed } = copy(
      [{ name: "Threshold", value: 0.5 }],
      [{ name: "Threshold", value: 0.5 }],
    );

    expect(copied).toStrictEqual({ params: 0 });
    expect(landed).toStrictEqual([]);
  });

  it.each([
    ["a hair apart", [0.5000001, 1000.005], 0],
    ["further apart", [0.5625, 1000.5], 2],
  ])("takes values %s as the same or different", (_how, source, count) => {
    const { copied } = copy(
      [
        { name: "Threshold", value: source[0] as number },
        { name: "Level", value: source[1] as number },
      ],
      [
        { name: "Threshold", value: 0.5 },
        { name: "Level", value: 1000 },
      ],
    );

    expect(copied).toStrictEqual({ params: count });
  });

  it("takes values that aren't numbers for the same when they are equal", () => {
    const { copied } = copy(
      [{ name: "Mode", value: "Hard" as unknown as number }],
      [{ name: "Mode", value: "Hard" as unknown as number }],
    );

    expect(copied).toStrictEqual({ params: 0 });
  });
});

/**
 * Copy A (0.125) and B (0.25) onto a target listing these names, all at 0.9.
 * @param targetNames - The names the target lists, in order
 * @returns What {@link copy} returns
 */
function copyAB(targetNames: string[]) {
  return copy(
    [
      { name: "A", value: 0.125 },
      { name: "B", value: 0.25 },
    ],
    targetNames.map((name) => ({ name, value: 0.9 })),
  );
}

describe("copyDeviceParams — pairing params that differ in order", () => {
  beforeEach(() => {
    mockNonExistentObjects();
  });

  it("pairs by name when the two devices list them in another order", () => {
    const { copied, registered } = copyAB(["B", "A"]);

    expect(copied).toStrictEqual({ params: 2 });
    expect(valuesOf(registered)).toStrictEqual([0.25, 0.125]);
  });

  it("leaves a name the target lists twice, and says so", () => {
    const { copied, registered } = copyAB(["B", "A", "A"]);

    expect(copied).toStrictEqual({
      params: 1,
      skipped: ["3 params not on both devices"],
    });
    expect(valuesOf(registered)).toStrictEqual([0.25, 0.9, 0.9]);
  });
});
