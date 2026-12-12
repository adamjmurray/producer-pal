// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// What a pad or chain write says about the params it has no use for, and which
// of its own writes it counts as landed.

import { beforeEach, describe, expect, it } from "vitest";
import "#src/live-api-adapter/live-api-extensions.ts";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import { children } from "#src/test/mocks/mock-live-api.ts";
import { registerMockObject } from "#src/test/mocks/mock-registry.ts";
import { newTargetNotes } from "#src/tools/shared/helpers/target-notes.ts";
import {
  type UpdatePropertyOptions,
  updateNonDeviceProperties,
} from "../../helpers/update-device-properties.ts";
import { updateDevice } from "../../update-device.ts";

/**
 * Write to a pad or chain and say what it noted along the way.
 * @param type - The target's Live type
 * @param options - What the call asked for
 * @returns The notes, and each phrase that landed
 */
function write(
  type: "DrumPad" | "DrumChain" | "Chain",
  options: UpdatePropertyOptions,
): { notes: ReturnType<typeof newTargetNotes>; landed: string[] } {
  registerMockObject("target", {
    path: "live_set tracks 0 devices 0 chains 0",
    type,
    properties: {},
  });

  const landed: string[] = [];
  const notes = newTargetNotes((phrase) => landed.push(phrase));

  updateNonDeviceProperties(LiveAPI.from("id target"), type, options, notes);

  return { notes, landed };
}

describe("updateNonDeviceProperties — what a target has no use for", () => {
  it("names the chain mixer and color params a drum pad ignores", () => {
    const { notes } = write("DrumPad", {
      color: "#FF0000",
      gainDb: -3,
      pan: 0.5,
      sendGainDb: -6,
      sendReturn: "A",
      sends: [{ return: "A", gainDb: -3 }],
    });

    expect(notes.said).toStrictEqual([
      "color, gainDb, pan, sendGainDb, sendReturn, sends ignored: can't be set on a drum pad",
    ]);
    expect(notes.refused).toStrictEqual([
      "color",
      "gainDb",
      "pan",
      "sendGainDb",
      "sendReturn",
      "sends",
    ]);
  });

  it("names the device-only and drum chain params a drum pad ignores", () => {
    const { notes } = write("DrumPad", {
      preset: "x",
      actions: ["a"],
      macroVariation: "create",
      macroVariationIndex: 1,
      macroCount: 4,
      abCompare: "a",
      copyParamsFrom: "5",
      chokeGroup: 2,
      mappedPitch: "C3",
    });

    expect(notes.refused).toStrictEqual([
      "preset",
      "actions",
      "macroVariation",
      "macroVariationIndex",
      "macroCount",
      "abCompare",
      "copyParamsFrom",
      "chokeGroup",
      "mappedPitch",
    ]);
  });

  it("names the drum chain params a plain chain ignores", () => {
    const { notes } = write("Chain", { chokeGroup: 2, mappedPitch: "C3" });

    expect(notes.said).toStrictEqual([
      "chokeGroup, mappedPitch ignored: can't be set on a chain",
    ]);
    expect(notes.refused).toStrictEqual(["chokeGroup", "mappedPitch"]);
  });
});

describe("updateNonDeviceProperties — what counts as landed", () => {
  it("counts each write a drum chain took, in the order made", () => {
    const { landed } = write("DrumChain", {
      mute: true,
      solo: true,
      color: "#FF0000",
      chokeGroup: 2,
      mappedPitch: "C3",
    });

    expect(landed).toStrictEqual([
      "mute",
      "solo",
      "color",
      "chokeGroup",
      "mappedPitch",
    ]);
  });
});

describe("updateDevice — what a plain device has no use for", () => {
  beforeEach(() => {
    registerMockObject("track-0", {
      path: livePath.track(0),
      type: "Track",
      properties: { devices: children("dev-0") },
    });
    registerMockObject("dev-0", {
      path: livePath.track(0).device(0),
      type: "Device",
    });
  });

  it.each([
    [
      {
        mute: true,
        solo: true,
        color: "#FF0000",
        gainDb: -3,
        pan: 0.5,
        sends: [{ return: "A", gainDb: -3 }],
        chokeGroup: 2,
        mappedPitch: "C3",
        macroVariation: "create",
        macroCount: 4,
      },
      "macroVariation, macroCount, mute, solo, color, gainDb, pan, sends, chokeGroup, mappedPitch",
    ],
    [{ sendGainDb: -6, sendReturn: "A" }, "sendGainDb, sendReturn"],
    [
      { macroVariation: "load", macroVariationIndex: 1 },
      "macroVariation, macroVariationIndex",
    ],
  ])("names %j as ignored", (args, names) => {
    expect(() => updateDevice({ id: "dev-0", ...args })).toThrow(
      `${names} ignored: can't be set on a device`,
    );
  });
});
