// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// What a macroCount write says when Live stops short of the count asked for, and
// when it needs no help from the remote script.

import { beforeEach, describe, expect, it, vi } from "vitest";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import {
  clearMockRegistry,
  registerMockObject,
} from "#src/test/mocks/mock-registry.ts";
import { requestNode } from "#src/live-api-adapter/protocols/node-request-v8-protocol.ts";
import {
  pathsAsked,
  remoteScriptSays,
} from "../../../tests/helpers/rack-macros-route-fixtures.ts";
import { updateDevice } from "../../update-device.ts";
import { registerMacroRack } from "../update-device-test-helpers.ts";

vi.mock(
  import("#src/live-api-adapter/protocols/node-request-v8-protocol.ts"),
  () => ({
    requestNode: vi.fn(),
    handleNodeResponse: vi.fn(),
  }),
);

/**
 * A rack whose add_macro does nothing, as when Live is at its limit.
 * @param count - The macros it shows
 * @returns The rack mock
 */
function registerStuckRack(
  count: number,
): ReturnType<typeof registerMockObject> {
  return registerMockObject("rack", {
    path: livePath.track(0).device(0),
    type: "RackDevice",
    properties: {
      can_have_chains: 1,
      visible_macro_count: count,
      has_macro_mappings: 0,
    },
    methods: { add_macro: () => null },
  });
}

describe("updateDevice macroCount that Live stops short of", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    clearMockRegistry();
  });

  it("says where it stopped when Live won't add another macro", async () => {
    const rack = registerStuckRack(4);

    expect(await updateDevice({ id: "rack", macroCount: 8 })).toStrictEqual({
      id: "rack",
      path: "t0/d0",
      detail: "macroCount landed at 4, not 8",
    });
    expect(rack.call).toHaveBeenCalledExactlyOnceWith("add_macro");
  });

  it("doesn't claim Live keeps one macro when it stopped at one going up", async () => {
    registerStuckRack(1);

    expect(await updateDevice({ id: "rack", macroCount: 2 })).toStrictEqual({
      id: "rack",
      path: "t0/d0",
      detail: "macroCount landed at 1, not 2",
    });
  });

  it("says where it stopped when Live won't remove another macro", async () => {
    registerMacroRack("rack", { count: 8, steps: [8], mapped: true });
    remoteScriptSays({ mapped: [7] });

    // Nothing was hidden, so nothing is said about mappings.
    expect(await updateDevice({ id: "rack", macroCount: 4 })).toStrictEqual({
      id: "rack",
      path: "t0/d0",
      detail: "macroCount landed at 8, not 4",
    });
  });

  it("says nothing about Live keeping one macro when it stopped above it", async () => {
    registerMacroRack("rack", { count: 2, steps: [2] });

    expect(await updateDevice({ id: "rack", macroCount: 0 })).toStrictEqual({
      id: "rack",
      path: "t0/d0",
      detail: "macroCount landed at 2, not 0",
    });
  });

  it("names the one macro a count of 7 hid when Live lands at 7", async () => {
    registerMacroRack("rack", { count: 8, steps: [7, 8], mapped: true });
    vi.mocked(requestNode).mockResolvedValue({
      success: true,
      result: { available: false },
    });

    expect(await updateDevice({ id: "rack", macroCount: 6 })).toStrictEqual({
      id: "rack",
      path: "t0/d0",
      detail:
        "macroCount landed at 7, not 6; macro 8 hidden; any mappings on them are kept",
    });
  });
});

describe("updateDevice macroCount, asking only when it must", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    clearMockRegistry();
  });

  it("doesn't ask about mapped macros when the count stays the same", async () => {
    registerMacroRack("rack", { count: 8, mapped: true });

    await updateDevice({ id: "rack", macroCount: 8 });

    expect(pathsAsked()).toStrictEqual([]);
  });

  it("says nothing when the remote script finds none of them mapped", async () => {
    registerMacroRack("rack", { count: 8, mapped: true });
    remoteScriptSays({ mapped: [2] });

    expect(await updateDevice({ id: "rack", macroCount: 4 })).toStrictEqual({
      id: "rack",
      path: "t0/d0",
    });
  });

  it("leaves a macro mapped at the count it landed on visible", async () => {
    registerMacroRack("rack", { count: 8, mapped: true });
    remoteScriptSays({ mapped: [4, 5] });

    expect(await updateDevice({ id: "rack", macroCount: 4 })).toStrictEqual({
      id: "rack",
      path: "t0/d0",
      detail: "macro 5 hidden; its mapping is kept",
    });
  });

  it("doesn't read the rack's params for a count every rack has", async () => {
    const rack = registerMacroRack("rack", { count: 8, macros: 16 });

    await updateDevice({ id: "rack", macroCount: 16 });

    expect(rack.get).not.toHaveBeenCalledWith("parameters");
  });
});
