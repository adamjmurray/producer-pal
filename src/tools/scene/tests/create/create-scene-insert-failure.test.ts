// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// What a create call says when an insert fails after padding, or the call's
// last step can't run.

import { afterEach, describe, expect, it, vi } from "vitest";
import "#src/live-api-adapter/live-api-extensions.ts";
import {
  beginWarningCapture,
  capturedWarnings,
  changedNothing,
} from "#src/shared/max/v8-warning-capture.ts";
import { setupSelectMock } from "#src/test/focus-test-helpers.ts";
import {
  type RegisteredMockObject,
  lookupMockObject,
} from "#src/test/mocks/mock-registry.ts";
import {
  LIVE_FAILURE,
  failCall,
  failOnCreated,
  registerScenes,
} from "#src/tools/shared/tests/write-conformance/write-conformance-fixtures.ts";
import { createScene } from "../../create-scene.ts";

vi.mock(import("#src/tools/session/select.ts"), () => ({
  select: vi.fn(),
}));

/**
 * @returns A Live Set with two scenes
 */
function setUpScenes(): RegisteredMockObject {
  registerScenes(2);

  return lookupMockObject("live_set") as RegisteredMockObject;
}

/**
 * Make Live ignore every create_scene that isn't padding.
 * @param liveSet - The Live Set
 */
function ignoreInserts(liveSet: RegisteredMockObject): void {
  const original = liveSet.call.getMockImplementation();

  liveSet.call.mockImplementation((name: string, ...args: unknown[]) =>
    name === "create_scene" && args[0] !== -1
      ? null
      : original?.(name, ...args),
  );
}

describe("createScene when an insert fails", () => {
  const selectMockRef = setupSelectMock();

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("notices a scene Live ignored even though the padding raised the count", () => {
    ignoreInserts(setUpScenes());

    expect(() => createScene({ path: "s5" })).toThrow(
      "Live did not create the scene; created s2-s4 to reach it",
    );
  });

  it("throws Live's own error, and counts the call as changing nothing, when nothing was left", () => {
    failCall(setUpScenes(), /^create_scene$/, 1);

    const capture = beginWarningCapture();
    let thrown: unknown;

    try {
      createScene({ path: "s+" });
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toStrictEqual(new Error(LIVE_FAILURE));
    expect((thrown as Error).cause).toBeUndefined();
    expect(changedNothing(capture)).toBe(true);
  });

  it("counts the call as having changed the Set when the padding stays", () => {
    failCall(setUpScenes(), /^create_scene$/, 4);

    const capture = beginWarningCapture();

    expect(() => createScene({ path: "s5" })).toThrow(LIVE_FAILURE);
    expect(changedNothing(capture)).toBe(false);
  });

  it("focuses the last scene it made, not one that failed after it", () => {
    failCall(setUpScenes(), /^create_scene$/, 2);

    const result = createScene({ path: "s+,s+", focus: true }) as Array<{
      id?: string;
    }>;

    expect(selectMockRef.get()).toHaveBeenCalledExactlyOnceWith({
      view: "session",
      id: result[0]?.id,
    });
  });

  it("focuses nothing when no scene was made", () => {
    const liveSet = setUpScenes();

    liveSet.call.mockImplementation(() => {
      throw new Error(LIVE_FAILURE);
    });

    expect(createScene({ path: "s+,s+", focus: true })).toStrictEqual([
      { path: "s+", ok: false, detail: LIVE_FAILURE },
      { path: "s+", ok: false, detail: LIVE_FAILURE },
    ]);
    expect(selectMockRef.get()).not.toHaveBeenCalled();
  });

  it("keeps each scene's own path and padding when the last step can't read the Set", () => {
    const liveSet = setUpScenes();

    failCall(liveSet, /^create_scene$/, 6);

    // The failed insert reads the Set once to see what it left; the last step
    // would read it again to place the others, and can't.
    const read = liveSet.get.getMockImplementation();
    let reads = 0;

    liveSet.get.mockImplementation((property: string) => {
      if (property === "scenes" && liveSet.call.mock.calls.length >= 6) {
        reads++;

        if (reads > 1) {
          throw new Error("Live can't be read");
        }
      }

      return read?.(property) ?? [0];
    });

    beginWarningCapture();

    expect(createScene({ path: "s2,s6,s6" })).toStrictEqual([
      { id: expect.any(String), path: "s2" },
      { id: expect.any(String), path: "s6", created: "s3-s5" },
      { path: "s6", ok: false, detail: LIVE_FAILURE },
    ]);
    expect(capturedWarnings()).toStrictEqual([
      expect.stringContaining("Final step failed"),
    ]);
  });

  it("settles a scene that was made but would not take its name without a warning", () => {
    failOnCreated(setUpScenes(), /^create_scene$/, 1);
    beginWarningCapture();

    createScene({ path: "s+,s+", name: "A,B" });

    expect(capturedWarnings()).toStrictEqual([]);
  });
});
