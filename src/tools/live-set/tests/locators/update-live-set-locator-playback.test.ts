// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { beforeEach, describe, expect, it } from "vitest";
import {
  type RegisteredMockObject,
  registerMockObject,
} from "#src/test/mocks/mock-registry.ts";
import { capturedWarnings } from "#src/shared/max/v8-warning-capture.ts";
import { updateLiveSet } from "#src/tools/live-set/update-live-set.ts";
import { simulateLocators } from "../update-live-set-test-helpers.ts";

const LOCATORS = [
  { time: 0, name: "Intro" },
  { time: 16, name: "Verse" },
];

describe("updateLiveSet - locators on a Set that is playing", () => {
  let liveSet: RegisteredMockObject;

  beforeEach(() => {
    liveSet = registerMockObject("live_set_id", { path: "live_set" });
  });

  it.each([
    ["id", { locatorId: "27" }],
    ["time", { locatorTime: "5|1" }],
    ["name", { locatorName: "Verse" }],
  ])("stops playback to delete a locator by %s", async (_, args) => {
    const set = simulateLocators(liveSet, LOCATORS, { playing: true });

    await updateLiveSet({ locatorOperation: "delete", ...args });

    expect(liveSet.call).toHaveBeenCalledWith("stop_playing");
    expect(capturedWarnings()).toContain("Playback stopped to modify locators");
    expect(set.locators()).toStrictEqual([{ time: 0, name: "Intro" }]);
  });

  it("leaves playback running when the delete finds no locator", async () => {
    simulateLocators(liveSet, LOCATORS, { playing: true });

    await updateLiveSet({ locatorOperation: "delete", locatorName: "Outro" });

    expect(liveSet.call).not.toHaveBeenCalledWith("stop_playing");
  });
});

describe("updateLiveSet - times in the meter the call sets", () => {
  it("reads a time in the new meter, not the one the Set has", async () => {
    const liveSet = registerMockObject("live_set_id", { path: "live_set" });
    const set = simulateLocators(liveSet);

    // 3|1 of 2/4 and 2|3 of 2/4 are both beat 4; in 4/4 they are beats 8 and 6.
    const result = await updateLiveSet({
      timeSignature: "2/4",
      locatorOperation: "create",
      locatorTime: "3|1,2|3",
    });

    expect(result.locator).toStrictEqual([
      {
        time: "3|1",
        detail: 'named again as "2|3" later in this call',
      },
      { operation: "create", id: "26" },
    ]);
    expect(set.locators()).toHaveLength(1);
  });

  it("keeps apart times that differ in the new meter", async () => {
    const liveSet = registerMockObject("live_set_id", { path: "live_set" });
    const set = simulateLocators(liveSet);

    const result = await updateLiveSet({
      timeSignature: "2/4",
      locatorOperation: "create",
      locatorTime: "1|1,3|1",
    });

    expect(result.locator).toStrictEqual([
      { operation: "create", id: "26" },
      { operation: "create", id: "27" },
    ]);
    expect(set.locators()).toHaveLength(2);
  });
});
