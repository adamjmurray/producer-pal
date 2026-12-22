// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// A blank path beside ids is dropped, and the call says so once it has a clip
// to update. A call that updated none has nothing to add.

import { describe, expect, it } from "vitest";
import { capturedWarnings } from "#src/shared/max/v8-warning-capture.ts";
import { mockNonExistentObjects } from "#src/test/mocks/mock-registry.ts";
import {
  setupMidiClipMock,
  setupUpdateClipMocks,
} from "#src/tools/clip/update/helpers/update-clip-test-helpers.ts";
import { updateClip } from "#src/tools/clip/update/update-clip.ts";

describe("updateClip - a blank path beside ids", () => {
  it("says it was ignored when an id names a clip", async () => {
    setupMidiClipMock(setupUpdateClipMocks().clip123);

    await updateClip({ id: "123", path: "", name: "A" });

    expect(capturedWarnings()).toStrictEqual([
      'blank path ignored: "id" names the clips',
    ]);
  });

  it("says nothing when no id names a clip", async () => {
    mockNonExistentObjects();

    await updateClip({ id: "gone,also-gone", path: "", name: "A" });

    expect(capturedWarnings()).toStrictEqual([]);
  });
});
