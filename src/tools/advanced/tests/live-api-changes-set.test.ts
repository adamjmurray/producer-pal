// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { toolDefLiveApi } from "#src/tools/advanced/live-api.def.ts";

describe("ppal-live-api changesSet", () => {
  const { changesSet } = toolDefLiveApi.toolOptions;
  const call = (type: unknown): boolean | undefined =>
    changesSet?.({ operations: [{ type }] });

  it.each([
    "get",
    "info",
    "getcount",
    "getstring",
    "get-property",
    "get-child-ids",
    "exists",
    "get-color",
    "get-field",
  ])("does not count a call made only of %s as a change", (type) => {
    expect(call(type)).toBe(false);
  });

  it.each([
    "set",
    "set-property",
    "call",
    "goto",
    "set-color",
    "set-path",
    "set-mode",
    "set-id",
    "call-method",
    "unknown-type",
  ])("counts %s as a change", (type) => {
    expect(call(type)).toBe(true);
  });

  it("counts one change among reads as a change", () => {
    expect(
      changesSet?.({
        operations: [{ type: "get" }, { type: "set" }, { type: "exists" }],
      }),
    ).toBe(true);
  });

  it("counts a missing list or an operation with no type as a change", () => {
    expect(changesSet?.({})).toBe(true);
    expect(changesSet?.({ operations: [{}] })).toBe(true);
    expect(changesSet?.({ operations: [null] })).toBe(true);
  });

  it("does not count an empty list as a change", () => {
    expect(changesSet?.({ operations: [] })).toBe(false);
  });
});
