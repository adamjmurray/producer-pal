// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { beforeEach, describe, expect, it, vi } from "vitest";
import { children } from "#src/test/mocks/mock-live-api.ts";
import {
  deleteMockObject,
  lookupMockObject,
} from "#src/test/mocks/mock-registry.ts";
import { codeExecSuccess } from "#src/tools/clip/code-exec/tests/code-exec-test-helpers.ts";
import { createClip } from "../../create-clip.ts";
import { setupDisplacingTrack } from "./create-clip-lane-mocks.ts";

vi.mock(
  import("#src/live-api-adapter/protocols/code-exec-v8-protocol.ts"),
  () => ({
    executeNoteCode: vi.fn(),
    executeNoteCodeWithData: vi.fn(),
    requestCodeExecution: vi.fn(),
    handleCodeExecResult: vi.fn(),
  }),
);

import { executeNoteCode } from "#src/live-api-adapter/protocols/code-exec-v8-protocol.ts";

describe("createClip - lanes after code ran", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  // Code runs across an await, so another request may have changed the lane.
  // The next clip says only what it covered of what is there now.
  it("doesn't say a clip covered one that was deleted meanwhile", async () => {
    setupDisplacingTrack(
      [{ id: "old", start: 16, end: 20 }],
      [
        { id: "made", start: 0, end: 4 },
        { id: "old", start: 16, end: 20 },
      ],
      [
        { id: "made", start: 0, end: 4 },
        { id: "made2", start: 16, end: 20 },
      ],
    );
    vi.mocked(executeNoteCode).mockImplementation(() => {
      const track = lookupMockObject("track-0");

      if (track != null) {
        track.properties.arrangement_clips = children("made");
      }

      deleteMockObject("old");

      return Promise.resolve(codeExecSuccess([]));
    });

    const result = await createClip({
      path: "t0[1|1],t0[5|1]",
      length: "1bar",
      code: "return []",
    });

    expect(executeNoteCode).toHaveBeenCalled();
    expect(result).toStrictEqual([
      { id: "made", path: "t0[1|1]", noteCount: 0 },
      { id: "made2", path: "t0[5|1]", noteCount: 0 },
    ]);
  });
});
