// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { beforeEach, describe, expect, it, vi } from "vitest";
import { sceneIdAtPath } from "#src/tools/shared/validation/path-target-lookup.ts";
import { parseSceneCall } from "../../helpers/call/parse-scene-call.ts";
import { sceneTargets } from "../../helpers/call/resolve-scene-targets.ts";

vi.mock(import("#src/tools/shared/validation/path-target-lookup.ts"), () => ({
  sceneIdAtPath: vi.fn(),
  sceneApiAtPath: vi.fn(),
}));

describe("sceneTargets", () => {
  beforeEach(() => {
    vi.mocked(sceneIdAtPath).mockReset();
  });

  /**
   * @returns The skip reason of the one path target
   */
  function skipOfS9(): unknown {
    const [target] = sceneTargets(parseSceneCall({ path: "s9", name: "A" }));

    return (target as { skip?: string }).skip;
  }

  it("says which tool makes a scene when a path names an empty place", () => {
    vi.mocked(sceneIdAtPath).mockReturnValue({
      id: null,
      reason: 'no scene at path "s9"',
      empty: true,
    });

    expect(skipOfS9()).toBe(
      'no scene at path "s9"; ppal-create-scene makes one',
    );
  });

  it("leaves another reason a path has no scene as it is", () => {
    vi.mocked(sceneIdAtPath).mockReturnValue({
      id: null,
      reason: "names something that is not a scene",
      empty: false,
    });

    expect(skipOfS9()).toBe("names something that is not a scene");
  });
});
