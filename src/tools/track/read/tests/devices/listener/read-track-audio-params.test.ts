// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it, vi } from "vitest";
import { publishedEnumValues } from "#src/test/helpers/enum-options-test-helpers.ts";

// The listener is a work-in-progress, gated on ENABLE_LISTENER so no release
// build publishes it. The schema is built at module load, so the build's flag
// decides the shape: reimport under each one.
describe("read-track listener params", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it.each([
    ["publishes them in a build with the listener", "true", true],
    ["leaves them out of a release build", undefined, false],
  ])("%s", async (_label, flag, published) => {
    vi.stubEnv("ENABLE_LISTENER", flag);
    vi.resetModules();

    const { toolDefReadTrack } =
      await import("#src/tools/track/read/read-track.def.ts");
    const { OPT_IN_ONLY_INCLUDE_OPTIONS } =
      await import("#src/tools/shared/tool-framework/include-params.ts");
    const params = Object.keys(toolDefReadTrack.toolOptions.inputSchema);

    for (const name of [
      "audioRange",
      "audioCompare",
      "audioReference",
      "audioReferenceRange",
    ]) {
      expect(params.includes(name)).toBe(published);
    }

    expect(
      publishedEnumValues(toolDefReadTrack, "include").includes("audio"),
    ).toBe(published);
    expect(OPT_IN_ONLY_INCLUDE_OPTIONS.track?.includes("audio") === true).toBe(
      published,
    );
  });
});
