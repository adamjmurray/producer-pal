// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { beforeEach, describe, expect, it } from "vitest";
import {
  type RegisteredMockObject,
  registerMockObject,
} from "#src/test/mocks/mock-registry.ts";
import { simulateLocators } from "#src/tools/live-set/tests/update-live-set-test-helpers.ts";
import {
  type LocatorArgs,
  type SongMeter,
  locatorTargets,
} from "../locator-targets.ts";

const METER_4_4: SongMeter = { timeSigNumerator: 4, timeSigDenominator: 4 };

describe("locatorTargets", () => {
  let liveSet: RegisteredMockObject;

  beforeEach(() => {
    liveSet = registerMockObject("live_set_id", { path: "live_set" });
    simulateLocators(liveSet, [
      { time: 0, name: "Intro" },
      { time: 16, name: "Verse, part 2" },
    ]);
  });

  /**
   * @param operation - The locator operation
   * @param args - The locator params
   * @returns The message the call is refused with
   */
  function refusal(operation: string, args: LocatorArgs): string {
    try {
      locatorTargets(operation, args, LiveAPI.from("live_set"), METER_4_4);
    } catch (error) {
      return (error as Error).message;
    }

    throw new Error("expected the call to be refused");
  }

  describe("when a call names nothing to act on", () => {
    it.each([
      ["create", {}, "locatorTime is required for create"],
      [
        "rename",
        { locatorName: "X" },
        "locatorId or locatorTime is required for rename",
      ],
      [
        "delete",
        {},
        "locatorId, locatorTime, or locatorName is required for delete",
      ],
    ])("says which params could have, on %s", (operation, args, message) => {
      expect(refusal(operation, args)).toBe(message);
    });

    it.each([
      ["create", { locatorTime: " " }, "locatorTime must not be empty"],
      [
        "delete",
        { locatorId: "", locatorTime: " " },
        "locatorId and locatorTime must not be empty",
      ],
    ])("says a blank param is blank, on %s", (operation, args, message) => {
      expect(refusal(operation, args)).toBe(message);
    });

    it("says a lone comma names nothing, which is not a blank param", () => {
      expect(refusal("delete", { locatorId: " ", locatorTime: "," })).toBe(
        'invalid locatorTime "," - it names nothing',
      );
    });

    it("needs a name to rename to", () => {
      expect(refusal("rename", { locatorId: "26" })).toBe(
        "locatorName is required for rename",
      );
    });

    it("refuses an operation it doesn't know", () => {
      expect(refusal("move", { locatorId: "26" })).toBe(
        "Unknown locator operation: move",
      );
    });
  });

  describe("times", () => {
    it("refuses a bar below 1", () => {
      expect(refusal("create", { locatorTime: "0|1" })).toMatch(
        /^bars are 1-indexed/,
      );
    });

    it("refuses a beat below 1", () => {
      expect(refusal("delete", { locatorTime: "1|0" })).toMatch(
        /^beats are 1-indexed/,
      );
    });
  });

  describe("names", () => {
    it("pairs one name per target", () => {
      expect(
        locatorTargets(
          "create",
          { locatorTime: "1|1,5|1", locatorName: "A,B" },
          LiveAPI.from("live_set"),
          METER_4_4,
        ),
      ).toStrictEqual([
        { param: "locatorTime", value: "1|1", name: "A" },
        { param: "locatorTime", value: "5|1", name: "B" },
      ]);
    });

    it("names the param with a hole in its name list", () => {
      expect(
        refusal("create", { locatorTime: "1|1,5|1,9|1", locatorName: "A,,C" }),
      ).toContain("locatorName");
    });

    it("splits a delete's names at commas that name no locator", () => {
      expect(
        locatorTargets(
          "delete",
          { locatorName: "Intro,Outro" },
          LiveAPI.from("live_set"),
          METER_4_4,
        ),
      ).toStrictEqual([
        { param: "locatorName", value: "Intro" },
        { param: "locatorName", value: "Outro" },
      ]);
    });

    it("keeps a delete's name whole when a locator has it, commas and all", () => {
      expect(
        locatorTargets(
          "delete",
          { locatorName: "Verse, part 2" },
          LiveAPI.from("live_set"),
          METER_4_4,
        ),
      ).toStrictEqual([{ param: "locatorName", value: "Verse, part 2" }]);
    });

    it("names the param with a hole in a delete's name list", () => {
      expect(refusal("delete", { locatorName: "Intro,,Outro" })).toContain(
        "locatorName",
      );
    });
  });

  describe("a rename's length mismatch", () => {
    it.each([
      ["ids", { locatorId: "26,27" }, "locatorId"],
      ["times", { locatorTime: "1|1,5|1" }, "locatorTime"],
      [
        "ids and times",
        { locatorId: "26", locatorTime: "5|1" },
        "locatorId and locatorTime",
      ],
      // A blank param counts as unsent.
      [
        "ids beside a blank time",
        { locatorId: "26,27", locatorTime: " " },
        "locatorId",
      ],
      [
        "times beside a blank id",
        { locatorId: " ", locatorTime: "1|1,5|1" },
        "locatorTime",
      ],
    ])("names the params that named the %s", (_, args, label) => {
      const message = refusal("rename", { ...args, locatorName: "A,B,C" });

      expect(message).toMatch(
        new RegExp(`^${label} names 2 locators but locatorName names 3 `),
      );
    });
  });
});
