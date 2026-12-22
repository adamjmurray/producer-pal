// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  beginLiveApiScope,
  endLiveApiScope,
  memoizedObject,
  memoizeObject,
  resetLiveApiTracking,
} from "#src/live-api-adapter/live-api-release.ts";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import {
  clearMockRegistry,
  registerMockObject,
} from "#src/test/mocks/mock-registry.ts";
import { LiveAPI } from "#src/test/mocks/mock-live-api.ts";
import { liveApi } from "#src/tools/advanced/live-api.ts";

interface Probes {
  grab?: (this: LiveAPI) => void;
  memoSeen?: () => unknown;
  memoize?: () => void;
}

// Not a target the tool itself resolves, so only a test can have put it there.
const KEY = "live_set tracks 9";

function memoizeKey(): void {
  memoizeObject(
    KEY,
    LiveAPI.from(KEY) as unknown as Parameters<typeof memoizeObject>[1],
  );
}

const probes = LiveAPI.prototype as unknown as Probes;

describe("liveApi objects and the request memo", () => {
  const seen: LiveAPI[] = [];

  beforeEach(() => {
    clearMockRegistry();
    resetLiveApiTracking();
    seen.length = 0;
    registerMockObject("1", { path: livePath.liveSet, type: "Song" });

    probes.grab = function (this: LiveAPI) {
      seen.push(this);
    };

    probes.memoSeen = () => memoizedObject(KEY);

    probes.memoize = () => {
      memoizeKey();
    };
  });

  afterEach(() => {
    delete probes.grab;
    delete probes.memoSeen;
    delete probes.memoize;
    vi.unstubAllEnvs();
  });

  it("hands its object back for reuse after a method that doesn't free it", () => {
    beginLiveApiScope();
    liveApi({ operations: [{ type: "call-method", method: "grab" }] });
    endLiveApiScope();
    beginLiveApiScope();

    expect(LiveAPI.from(livePath.liveSet)).toBe(seen[0]);

    endLiveApiScope();
  });

  it("starts from an empty memo, so it gets its own object", () => {
    memoizeKey();

    const { results } = liveApi({
      operations: [{ type: "call-method", method: "memoSeen" }],
    });

    expect(results[0]).toBeUndefined();
  });

  it("gives an operation with its own path an object nothing else shares", () => {
    vi.stubEnv("ENABLE_OBJECT_PROBE", "true");
    registerMockObject("7", { path: livePath.track(0), type: "Track" });

    const { results } = liveApi({
      operations: [
        { type: "call-method", method: "memoize" },
        {
          path: String(livePath.track(0)),
          type: "call-method",
          method: "memoSeen",
        },
      ],
    });

    expect(results[1]).toBeUndefined();
  });
});
