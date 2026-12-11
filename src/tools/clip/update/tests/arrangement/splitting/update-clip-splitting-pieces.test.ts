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
import { livePath } from "#src/shared/live-api-path-builders.ts";
import {
  deleteMockObject,
  registerMockObject,
} from "#src/test/mocks/mock-registry.ts";
import {
  registerSessionClip,
  setupClipSplittingMocks,
} from "#src/tools/shared/arrangement/tests/helpers/arrangement-splitting-test-helpers.ts";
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

  it("numbers a session clip the cut doesn't touch as one clip, whatever its own length", async () => {
    setupClipSplittingMocks("clip_1");
    // Long enough that the split point would fall inside it, were it cut.
    registerSessionClip().properties.end_time = 8;
    vi.mocked(executeNoteCode).mockResolvedValue(
      codeExecSuccess([codeNote(60, 0)]),
    );

    await updateClip({
      id: "session_clip,clip_1",
      arrangementSplit: "2|1",
      code: "return notes",
    });

    expect(
      vi.mocked(executeNoteCode).mock.calls.map((call) => call.slice(3, 5)),
    ).toStrictEqual([
      [0, 3],
      [1, 3],
      [2, 3],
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

  it("keeps the clip's id on the entry of a clip named by path whose split left no clip behind", async () => {
    const { callState } = setupClipSplittingMocks("clip_1");

    // The only clip the track reports once the cut is done starts far outside
    // the span the cut clip occupied, so no piece buckets into it.
    registerMockObject("elsewhere", {
      path: livePath.track(0).arrangementClip(5),
      type: "Clip",
      properties: { start_time: 999, is_arrangement_clip: 1 },
    });

    const { trackMock } = callState;
    const cut = trackMock.call.getMockImplementation() as (
      method: string,
      ...args: unknown[]
    ) => unknown;
    const listed = trackMock.get.getMockImplementation();

    trackMock.call.mockImplementation((method: string, ...args: unknown[]) => {
      const answer = cut(method, ...args);

      if (method === "delete_clip" && args[0] === "id dup_1") {
        trackMock.get.mockImplementation((prop: string) =>
          prop === "arrangement_clips"
            ? ["id", "elsewhere"]
            : (listed?.(prop) ?? [0]),
        );
      }

      return answer;
    });

    expect(
      await updateClip({ path: "t0[1|1]", arrangementSplit: "2|1" }),
    ).toStrictEqual({
      id: "clip_1",
      path: "t0[1|1]",
      detail: "not updated: no clip was left to update; already changed: split",
    });
  });

  it("keeps the entry of a clip the cut left one piece of, though the rest of what was asked did nothing", async () => {
    const { callState } = setupClipSplittingMocks("clip_1");
    const cut = callState.trackMock.call.getMockImplementation() as (
      method: string,
      ...args: unknown[]
    ) => unknown;

    // The second piece goes as the holding copy is removed.
    callState.trackMock.call.mockImplementation(
      (method: string, ...args: unknown[]) => {
        const answer = cut(method, ...args);

        if (method === "delete_clip" && args[0] === "id dup_1") {
          deleteMockObject("dup_2");
        }

        return answer;
      },
    );

    const result = await updateClip({
      id: "clip_1",
      arrangementSplit: "2|1",
      gainDb: 3,
    });

    expect(result).toStrictEqual({
      id: "clip_1",
      path: "t0[1|1]",
      detail: "gainDb ignored: the clip is MIDI",
    });
  });

  it("measures a clip named twice once, and still says when no split point falls inside it", async () => {
    setupClipSplittingMocks("clip_1");

    await updateClip({ id: "clip_1,clip_1", arrangementSplit: "50|1" });

    expect(capturedWarnings()).toStrictEqual([
      "arrangementSplit cut nothing: no split point falls inside any of the clips. Positions are on the song timeline; the clips span clip_1 (1|1 to 5|1).",
    ]);
  });
});
