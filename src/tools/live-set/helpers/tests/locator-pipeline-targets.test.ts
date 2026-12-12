// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { beforeEach, describe, expect, it } from "vitest";
import { SAME_TIME_EPSILON } from "#src/shared/config.ts";
import { registerMockObject } from "#src/test/mocks/mock-registry.ts";
import { simulateLocators } from "#src/tools/live-set/tests/update-live-set-test-helpers.ts";
import { locatorPipelineTargets } from "../locator-pipeline-targets.ts";
import { type LocatorTarget, type SongMeter } from "../locator-targets.ts";

const METER_4_4: SongMeter = { timeSigNumerator: 4, timeSigDenominator: 4 };

/** Ids 26, 27 and 28 at bars 1, 5 and 9; two of them named alike. */
const LOCATORS = [
  { time: 0, name: "Verse" },
  { time: 16, name: "Chorus" },
  { time: 32, name: "Verse" },
];

describe("locatorPipelineTargets", () => {
  beforeEach(() => {
    simulateLocators(
      registerMockObject("live_set_id", { path: "live_set" }),
      LOCATORS,
    );
  });

  /**
   * @param targets - The locators a call names
   * @returns The keys each target is worked out to share with the others
   */
  function keysOf(targets: LocatorTarget[]): unknown[] {
    return locatorPipelineTargets(
      LiveAPI.from("live_set"),
      targets,
      METER_4_4,
    ).map((target) => target.keys);
  }

  it("addresses each locator in the spelling the caller used", () => {
    const targets = locatorPipelineTargets(
      LiveAPI.from("live_set"),
      [
        { param: "locatorId", value: "26" },
        { param: "locatorTime", value: "5|1" },
        { param: "locatorName", value: "Verse" },
      ],
      METER_4_4,
    );

    expect(targets.map((target) => target.named)).toStrictEqual([
      { param: "id", value: "26" },
      { param: "time", value: "5|1" },
      { param: "name", value: "Verse" },
    ]);
  });

  it("works out no keys for a lone locator, which has nothing to share with", () => {
    const [target] = locatorPipelineTargets(
      LiveAPI.from("live_set"),
      [{ param: "locatorId", value: "26" }],
      METER_4_4,
    );

    expect(target).not.toHaveProperty("keys");
  });

  it("keys a locator that is there by its id, however it was named", () => {
    expect(
      keysOf([
        { param: "locatorId", value: "26" },
        { param: "locatorTime", value: "5|1" },
      ]),
    ).toStrictEqual([["locator:26"], ["locator:27"]]);
  });

  it("keys a name by every locator that has it", () => {
    expect(
      keysOf([
        { param: "locatorName", value: "Verse" },
        { param: "locatorName", value: "Chorus" },
      ]),
    ).toStrictEqual([["locator:26", "locator:28"], ["locator:27"]]);
  });

  it("keys what names no locator by what it asked for", () => {
    expect(
      keysOf([
        { param: "locatorName", value: "Outro" },
        { param: "locatorId", value: "99" },
        { param: "locatorTime", value: "20|1" },
      ]),
    ).toStrictEqual([
      ["name:Outro"],
      ["id:99"],
      [`time:${Math.round(76 / SAME_TIME_EPSILON)}`],
    ]);
  });
});
