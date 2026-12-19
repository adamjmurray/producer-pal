// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import "#src/live-api-adapter/live-api-extensions.ts";
import {
  beginWarningCapture,
  capturedWarnings,
  changedNothing,
} from "#src/shared/max/v8-warning-capture.ts";
import {
  LIVE_FAILURE,
  failCall,
  failOnSet,
} from "#src/tools/shared/tests/write-conformance/write-conformance-fixtures.ts";
import { createScene } from "../../create-scene.ts";
import {
  setupCaptureMocks,
  setupCapturePastTheEnd,
} from "./capture-scene-mocks.ts";

describe("createScene capture", () => {
  it("names the scene where it landed, not at the end of the Set", () => {
    // Scene 0 is selected out of three, so the capture lands at 1.
    setupCaptureMocks(0, [], 3);

    expect(createScene({ capture: true })).toStrictEqual({
      id: "live_set/scenes/1",
      path: "s1",
      clips: [],
    });
  });

  it("settles a capture without a warning", () => {
    setupCaptureMocks();
    beginWarningCapture();

    createScene({ capture: true, name: "Take" });

    expect(capturedWarnings()).toStrictEqual([]);
  });

  it("refuses count with capture before anything is made", () => {
    const { liveSet } = setupCaptureMocks();

    expect(() => createScene({ capture: true, count: 2 })).toThrow(
      "count can't be used with capture",
    );
    expect(liveSet.call).not.toHaveBeenCalled();
  });

  it("refuses a time signature Live can't keep before capturing", () => {
    const { liveSet } = setupCaptureMocks();

    expect(() => createScene({ capture: true, timeSignature: "4/3" })).toThrow(
      'timeSignature "4/3" has a denominator Live can\'t keep',
    );
    expect(liveSet.call).not.toHaveBeenCalled();
  });

  it("keeps the captured scene's entry when it would not take its name", () => {
    const { newScene } = setupCaptureMocks();

    failOnSet(newScene);

    expect(createScene({ capture: true, name: "Take" })).toStrictEqual({
      id: "live_set/scenes/2",
      path: "s2",
      detail: `${LIVE_FAILURE}; already changed: scene captured`,
    });
  });

  it("names the empty scenes added for a capture Live then refused", () => {
    const liveSet = setupCapturePastTheEnd();

    failCall(liveSet, /^capture_and_insert_scene$/, 1);

    const capture = beginWarningCapture();

    expect(() => createScene({ capture: true, path: "s4" })).toThrow(
      `${LIVE_FAILURE}; created s2-s3 to reach it`,
    );
    // The scenes stay, so the call isn't one that changed nothing.
    expect(changedNothing(capture)).toBe(false);
  });

  it("throws when Live ignores the capture, though a scene stands at its index", () => {
    const { liveSet } = setupCaptureMocks();

    liveSet.methods.capture_and_insert_scene = () => null;

    expect(() => createScene({ capture: true })).toThrow(
      "Live did not capture a scene",
    );
  });
});
