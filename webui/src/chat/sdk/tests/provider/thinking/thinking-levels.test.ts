// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import {
  fitThinkingEffort,
  fittedThinkingLabel,
  THINKING_LEVELS,
  thinkingOptions,
  toThinkingEffort,
} from "#webui/chat/sdk/provider/thinking-levels";

describe("toThinkingEffort", () => {
  it.each([
    ["Default", "auto"],
    ["Off", "off"],
    ["Minimal", "minimal"],
    ["Extra high", "xhigh"],
    ["Max", "max"],
    ["Legacy", "auto"],
  ])("maps %s to %s", (label, effort) => {
    expect(toThinkingEffort(label)).toBe(effort);
  });

  it("keeps the settings saved before levels", () => {
    expect(THINKING_LEVELS).toStrictEqual(
      expect.arrayContaining(["Default", "Max", "Off"]),
    );
  });
});

describe("fitThinkingEffort", () => {
  it("keeps a level the model takes, and Default", () => {
    expect(fitThinkingEffort("medium", ["low", "medium"])).toBe("medium");
    expect(fitThinkingEffort("auto", [])).toBe("auto");
  });

  it("sends Off and Max to the weakest and strongest level", () => {
    expect(fitThinkingEffort("off", ["low", "high"])).toBe("low");
    expect(fitThinkingEffort("max", ["low", "high"])).toBe("high");
  });

  it("rounds a missing level to the nearest, up on a tie", () => {
    expect(fitThinkingEffort("minimal", ["low", "xhigh"])).toBe("low");
    expect(fitThinkingEffort("medium", ["low", "high"])).toBe("high");
  });

  it("never turns thinking off for a level other than Off", () => {
    // An on/off model: Default already means on.
    expect(fitThinkingEffort("max", ["off"])).toBe("auto");
    expect(fitThinkingEffort("low", ["off", "high"])).toBe("high");
  });

  it("sends nothing to a model with no levels", () => {
    expect(fitThinkingEffort("high", [])).toBe("auto");
  });
});

describe("labels", () => {
  it("offers Default then the model's levels", () => {
    expect(thinkingOptions(["off", "xhigh"])).toStrictEqual([
      "Default",
      "Off",
      "Extra high",
    ]);
  });

  it("shows a stored setting as the level it runs", () => {
    expect(fittedThinkingLabel("Max", ["low", "high"])).toBe("High");
    expect(fittedThinkingLabel("Max", ["off"])).toBe("Default");
  });
});
