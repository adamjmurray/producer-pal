// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

/**
 * @vitest-environment happy-dom
 */
import { describe, expect, it, vi } from "vitest";
import { isMobile } from "#webui/utils/is-mobile";

describe("isMobile", () => {
  it("returns true when viewport is below 768px", () => {
    vi.spyOn(window, "matchMedia").mockReturnValue({
      matches: true,
    } as MediaQueryList);

    expect(isMobile()).toBe(true);
  });

  it("returns false when viewport is at or above 768px", () => {
    vi.spyOn(window, "matchMedia").mockReturnValue({
      matches: false,
    } as MediaQueryList);

    expect(isMobile()).toBe(false);
  });
});
