// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// goto and set-path can't pick which device this_device means, so a call that
// aims one at it is refused before anything runs.

import { beforeEach, describe, expect, it } from "vitest";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import {
  clearMockRegistry,
  registerMockObject,
  type RegisteredMockObject,
} from "#src/test/mocks/mock-registry.ts";
import { liveApi } from "#src/tools/advanced/live-api.ts";
import { type LiveApiOperation } from "#src/tools/advanced/live-api-operations.ts";

describe("liveApi retargeting to this_device", () => {
  let liveSet: RegisteredMockObject;

  beforeEach(() => {
    clearMockRegistry();
    liveSet = registerMockObject("1", { path: livePath.liveSet, type: "Song" });
  });

  it.each([
    ["goto", "this_device"],
    ["goto", "this_device canonical_parent"],
    ["goto", " this_device"],
    ["goto", "this_device\nparameters 0"],
    ["set-path", "this_device"],
    ["set-path", "this_device parameters 0"],
  ] as const)("refuses %s %j", (type, value) => {
    expect(() => liveApi({ operations: [{ type, value }] })).toThrow(
      `operations[0] (counting from 0): ${type} to "${value}" is refused: it can land on a hosted plug-in's device. Use path: "this_device ..." instead`,
    );
  });

  it.each(["this_device", "this_device canonical_parent", "this_device "])(
    "refuses call-method goto with %j",
    (target) => {
      expect(() =>
        liveApi({
          operations: [{ type: "call-method", method: "goto", args: [target] }],
        }),
      ).toThrow(
        `operations[0] (counting from 0): call-method goto to "${target}" is refused`,
      );
    },
  );

  it("lets call-method goto other targets, and other methods, through", () => {
    registerMockObject("2", { path: "live_set tracks 0", type: "Track" });

    expect(
      liveApi({
        operations: [
          { type: "call-method", method: "goto", args: ["live_set tracks 0"] },
          { type: "call-method", method: "getcount", args: ["devices"] },
        ],
      }).path,
    ).toBe("live_set tracks 0");
  });

  it("refuses before running the operations ahead of it", () => {
    const operations: LiveApiOperation[] = [
      { type: "set", property: "tempo", value: 100 },
      { type: "goto", value: "this_device" },
    ];

    expect(() => liveApi({ operations })).toThrow("operations[1]");
    expect(liveSet.set).not.toHaveBeenCalled();
  });

  it("still allows other targets, and this_device as the call's path", () => {
    registerMockObject("2", { path: "live_set tracks 0", type: "Track" });
    registerMockObject("this_device", {
      path: "live_set tracks 0 devices 0",
      type: "Device",
    });

    expect(
      liveApi({ operations: [{ type: "goto", value: "live_set tracks 0" }] })
        .path,
    ).toBe("live_set tracks 0");
    expect(
      liveApi({ path: "this_device", operations: [{ type: "exists" }] }).path,
    ).toBe("live_set tracks 0 devices 0");
  });
});
