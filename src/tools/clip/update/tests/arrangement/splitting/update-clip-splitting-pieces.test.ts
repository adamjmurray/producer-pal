// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// A split's pieces each have an entry. One that fails says what had already
// landed on it, and the clip is still counted as written.

import { describe, expect, it, vi } from "vitest";
import {
  codeExecSuccess,
  codeNote,
} from "#src/tools/clip/code-exec/tests/code-exec-test-helpers.ts";
import { capturedWarnings } from "#src/shared/max/v8-warning-capture.ts";
import { setupClipSplittingMocks } from "#src/tools/shared/arrangement/tests/helpers/arrangement-splitting-test-helpers.ts";
import { updateClip } from "#src/tools/clip/update/update-clip.ts";
import { failNoteReadOf } from "./splitting-piece-test-helpers.ts";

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

describe("updateClip - a split piece that fails", () => {
  it("names what had landed on it, and still updates the other piece", async () => {
    const clipId = "clip_1";

    setupClipSplittingMocks(clipId);

    failNoteReadOf(clipId);

    const result = await updateClip(
      {
        id: clipId,
        arrangementSplit: "2|1",
        name: "Cut",
        transforms: "velocity *= 2",
      },
      {},
    );

    expect(result).toStrictEqual([
      {
        id: clipId,
        path: "t0[1|1]",
        detail:
          "update stopped partway: Live refused the note read; already changed: name",
      },
      expect.objectContaining({ id: "dup_2", path: "t0[2|1]" }),
    ]);
  });

  it("numbers the pieces of a cut clip in order, as clips of the call", async () => {
    setupClipSplittingMocks("clip_1");
    vi.mocked(executeNoteCode).mockResolvedValue(
      codeExecSuccess([codeNote(60, 0)]),
    );

    await updateClip({
      id: "clip_1",
      arrangementSplit: "2|1",
      code: "return notes",
    });

    // clip.index and clip.count, as the code sees them
    expect(
      vi.mocked(executeNoteCode).mock.calls.map((call) => call.slice(3, 5)),
    ).toStrictEqual([
      [0, 2],
      [1, 2],
    ]);
  });

  it("says when no split point falls inside the clip, and still updates it", async () => {
    setupClipSplittingMocks("clip_1");

    const result = await updateClip({
      id: "clip_1",
      arrangementSplit: "50|1",
      name: "x",
    });

    expect(result).toStrictEqual({ id: "clip_1", path: "t0[1|1]" });
    expect(capturedWarnings()).toStrictEqual([
      "arrangementSplit cut nothing: no split point falls inside any of the clips. Positions are on the song timeline; the clips span clip_1 (1|1 to 5|1).",
    ]);
  });
});
