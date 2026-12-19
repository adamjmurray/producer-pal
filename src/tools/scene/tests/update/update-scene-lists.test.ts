// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { beforeEach, describe, expect, it } from "vitest";
import { updateScene } from "../../update-scene.ts";
import { registerThreeScenes } from "../scene-fixtures.ts";
import "#src/live-api-adapter/live-api-extensions.ts";

/**
 * @param args - The update-scene args
 * @returns The message the call is refused with
 */
function refusal(args: Parameters<typeof updateScene>[0]): string {
  try {
    updateScene(args);
  } catch (error) {
    return (error as Error).message;
  }

  throw new Error("expected the call to be refused");
}

describe("updateScene - what a call must name", () => {
  beforeEach(() => {
    registerThreeScenes();
  });

  it("asks for an id or a path when it names no scene", () => {
    expect(refusal({ name: "A" })).toBe(
      'id or path is required, e.g. path: "s0"; ppal-read-live-set (include scenes) lists them',
    );
  });

  it.each([
    ["name", { id: "123,456", name: "A,B,C" }],
    ["color", { id: "123,456", color: "#FF3636,#1AFF2F,#FF0000" }],
    ["timeSignature", { id: "123,456", timeSignature: "4/4,3/4,6/8" }],
  ])("says which param's list is the wrong length: %s", (param, args) => {
    expect(refusal(args)).toMatch(
      new RegExp(`^id names 2 entries but ${param} names 3 entries\\. `),
    );
  });

  it("names the hole in a time signature list", () => {
    expect(refusal({ id: "123,456,789", timeSignature: "4/4,,3/4" })).toBe(
      'invalid timeSignature "4/4,,3/4" - it has an empty entry. Drop the extra comma, or give every item a value.',
    );
  });
});
