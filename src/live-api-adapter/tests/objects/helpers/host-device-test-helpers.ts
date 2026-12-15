// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { expect } from "vitest";
import { heldHostDevice } from "#src/live-api-adapter/live-api-release.ts";

/**
 * Expect a new Producer Pal device object to be held in place of `previous`,
 * and `this_device` lookups to hand it back.
 * @param previous - The object that was held before it was given up
 */
export function expectNewHeldHostDevice(
  previous: LiveAPI | null | undefined,
): void {
  expect(heldHostDevice()).not.toBe(previous);
  expect(LiveAPI.from("this_device")).toBe(heldHostDevice());
  expect(LiveAPI.from("this_device").path).toBe("this_device");
}
