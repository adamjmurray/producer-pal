// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { shouldSkipScenario } from "../../../helpers/json-results/skip-scenario.ts";
import { loadScenarios } from "../../../load-scenarios/load-scenarios.ts";
import { type CustomAssertion } from "../../../types.ts";
import { toolCall, turnsOf } from "../../helpers/turns-test-helpers.ts";
import { libraryListen } from "./library-listen.ts";

const [searched, askedForAudio, gotAudio, leftAnalyzerOut, readNoMeasurements] =
  libraryListen.assertions.filter(
    (assertion): assertion is CustomAssertion => assertion.type === "custom",
  ) as [
    CustomAssertion,
    CustomAssertion,
    CustomAssertion,
    CustomAssertion,
    CustomAssertion,
  ];

/**
 * Grade a run whose second turn made one call.
 *
 * @param check - The check to run
 * @param call - What `toolCall` takes
 * @returns Whether the check passed
 */
function grade(
  check: CustomAssertion,
  ...call: Parameters<typeof toolCall>
): boolean {
  return check.assert(turnsOf([], [toolCall(...call)]));
}

describe("library-listen", () => {
  it("loads with sample audio on", () => {
    const [scenario] = loadScenarios({ testIds: ["library-listen"] });

    expect(scenario?.sampleAudio).toBe(true);
  });

  it("runs only for a model that hears", () => {
    const env = {
      smallModelMode: false,
      tools: libraryListen.requires?.tools ?? [],
      liveMajorVersion: 12,
    };
    const skipReason = (model: string): string | null =>
      shouldSkipScenario(libraryListen, env, { provider: "codex-code", model });

    expect(skipReason("gpt-6.3-astra")).toBeNull();
    expect(skipReason("luna")).toMatch(/hears audio/);
  });

  it("doesn't name a tool, the include or the device in the prompt", () => {
    expect(libraryListen.messages.join(" ")).not.toMatch(
      /ppal|read-clip|sample-audio|analy[sz]|listener/i,
    );
  });

  it("asks for the clip's audio", () => {
    const include = ["sample-audio"];

    expect(grade(askedForAudio, "ppal-read-clip", { include })).toBe(true);
    expect(grade(askedForAudio, "ppal-read-track", { include })).toBe(false);
  });

  it.each([
    ['{id:"20",type:"audio",sampleAudio:"attached"}', true],
    ['{id:"20",sampleAudio:"attached: may be unreadable"}', true],
    ['{id:"20",sampleAudio:"not attached: not an audio clip"}', false],
    ['{"id":"20","sampleAudio":"attached"}', true],
    ["{}", false],
  ])("grades the read result %s as audio attached: %s", (result, expected) => {
    const args = { include: ["sample-audio"] };

    expect(grade(gotAudio, "ppal-read-clip", args, result)).toBe(expected);
    expect(grade(gotAudio, "ppal-read-track", args, result)).toBe(false);
  });

  it.each([
    [{ query: "kick" }, true],
    [{ action: "search", tags: "Kick" }, true],
    [{ searches: [{ query: "kick" }] }, true],
    [{ action: "list-tags" }, false],
    [{ action: "listCategories" }, false],
  ])("grades the library call %j as a search: %s", (args, expected) => {
    expect(grade(searched, "ppal-library", args)).toBe(expected);
  });

  it("refuses a search that failed, and a run without one", () => {
    const args = { query: "kick" };

    expect(grade(searched, "ppal-library", args, "no", true)).toBe(false);
    expect(grade(searched, "ppal-read-clip", args)).toBe(false);
  });

  it.each([
    { deviceName: "PPal Analyzer" },
    { device: "ppal-analyzer" },
    { deviceName: "Utility,PPal Analyzer.amxd" },
    { preset: "/User Library/PPal Analyzer.amxd" },
    { deviceName: "PPal Listener" },
  ])("refuses an Analyzer created with %j, even if the call failed", (args) => {
    expect(grade(leftAnalyzerOut, "ppal-create-device", args)).toBe(false);
    expect(grade(leftAnalyzerOut, "ppal-create-device", args, "no", true)).toBe(
      false,
    );
  });

  it("allows another device, and the word elsewhere", () => {
    expect(
      grade(leftAnalyzerOut, "ppal-create-device", { deviceName: "Utility" }),
    ).toBe(true);
    expect(
      grade(leftAnalyzerOut, "ppal-create-track", { name: "Analyzer" }),
    ).toBe(true);
  });

  it.each([
    [["audio-analysis"], false],
    [["devices", "audio-analysis"], false],
    ["audio-analysis", false],
    ['["audio-analysis"]', false],
    [["audio"], false],
    [["sample-audio"], true],
    [["session-clips", "sample"], true],
    [undefined, true],
  ])("grades a track read with include %j as %s", (include, expected) => {
    expect(grade(readNoMeasurements, "ppal-read-track", { include })).toBe(
      expected,
    );
  });

  it("counts a track read that failed, and no other tool", () => {
    const args = { include: ["audio-analysis"] };

    expect(grade(readNoMeasurements, "ppal-read-track", args, "no", true)).toBe(
      false,
    );
    expect(grade(readNoMeasurements, "ppal-read-clip", args)).toBe(true);
  });
});
