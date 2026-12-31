// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { beforeEach, describe, expect, it, vi } from "vitest";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import { children } from "#src/test/mocks/mock-live-api.ts";
import {
  type RegisteredMockObject,
  registerMockObject,
} from "#src/test/mocks/mock-registry.ts";
import {
  codeNote,
  toLiveApiNote,
  codeExecSuccess,
  codeExecFailure,
} from "#src/tools/clip/code-exec/tests/code-exec-test-helpers.ts";
import { createClip } from "../../create-clip.ts";

// Mock the code execution protocol module
vi.mock(
  import("#src/live-api-adapter/protocols/code-exec-v8-protocol.ts"),
  () => ({
    executeNoteCode: vi.fn(),
    executeNoteCodeWithData: vi.fn(),
    requestCodeExecution: vi.fn(),
    handleCodeExecResult: vi.fn(),
  }),
);

// Import the mocked module to configure per-test behavior
import { executeNoteCode } from "#src/live-api-adapter/protocols/code-exec-v8-protocol.ts";
import { capturedWarnings } from "#src/shared/max/v8-warning-capture.ts";

interface SessionCodeExecMocks {
  clipsByScene: Map<number, RegisteredMockObject>;
}

function setupSessionCodeExecMocks(
  sceneIndices: number[],
): SessionCodeExecMocks {
  const sceneIds = sceneIndices.map((sceneIndex) => `scene${sceneIndex}`);

  registerMockObject("live-set", {
    path: "live_set",
    properties: {
      signature_numerator: 4,
      signature_denominator: 4,
      scenes: children(...sceneIds),
    },
  });
  registerMockObject("track-0", {
    path: livePath.track(0),
  });

  const clipsByScene = new Map<number, RegisteredMockObject>();

  for (const sceneIndex of sceneIndices) {
    registerMockObject(`clip-slot-0-${sceneIndex}`, {
      path: livePath.track(0).clipSlot(sceneIndex),
      properties: { has_clip: 0 },
    });

    const clip = registerMockObject(
      `live_set/tracks/0/clip_slots/${sceneIndex}/clip`,
      {
        path: livePath.track(0).clipSlot(sceneIndex).clip(),
        properties: { length: 4 },
      },
    );

    clipsByScene.set(sceneIndex, clip);
  }

  return { clipsByScene };
}

/**
 * Track added notes per clip handle for get_notes_extended responses.
 * @param clips - Clip handles to track
 * @param cutsOverlaps - Whether to cut an earlier note at the next same-pitch
 *   note's start, as Live does
 */
function setupNoteTrackingMock(
  clips: RegisteredMockObject[],
  cutsOverlaps = false,
): void {
  const addedNotes = new Map<string, unknown[]>();

  for (const handle of clips) {
    addedNotes.set(handle.id, []);

    handle.call.mockImplementation((method: string, ...args: unknown[]) => {
      const existing = addedNotes.get(handle.id) ?? [];

      if (method === "remove_notes_extended") {
        addedNotes.set(handle.id, []);

        return null;
      }

      if (method === "add_new_notes") {
        const firstArg = args[0] as { notes?: unknown[] } | undefined;

        const added = (firstArg?.notes ?? []) as Array<{
          pitch: number;
          start_time: number;
          duration: number;
        }>;
        const sorted = added.toSorted(
          (a, b) => a.pitch - b.pitch || a.start_time - b.start_time,
        );
        const kept = sorted.map((note, i) => {
          const next = sorted[i + 1];

          return cutsOverlaps &&
            next?.pitch === note.pitch &&
            next.start_time < note.start_time + note.duration
            ? { ...note, duration: next.start_time - note.start_time }
            : note;
        });

        addedNotes.set(handle.id, [...existing, ...kept]);

        return null;
      }

      if (method === "get_notes_extended") {
        return JSON.stringify({ notes: addedNotes.get(handle.id) ?? [] });
      }

      return null;
    });
  }
}

/**
 * One session slot whose code returns `notes`, tracking what Live stores.
 * @param notes - What the code returns
 * @param cutsOverlaps - Whether Live cuts overlapping notes short
 */
function mockCodeNotes(
  notes: Parameters<typeof codeExecSuccess>[0],
  cutsOverlaps?: boolean,
): void {
  const { clipsByScene } = setupSessionCodeExecMocks([0]);

  setupNoteTrackingMock(
    [clipsByScene.get(0) as RegisteredMockObject],
    cutsOverlaps,
  );
  vi.mocked(executeNoteCode).mockResolvedValue(codeExecSuccess(notes));
}

describe("createClip - code execution", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("should apply code to a created session clip", async () => {
    const { clipsByScene } = setupSessionCodeExecMocks([0]);
    const clip = clipsByScene.get(0);

    expect(clip).toBeDefined();

    if (clip == null) {
      throw new Error("Expected clip handle for scene 0");
    }

    setupNoteTrackingMock([clip]);

    const notes = [codeNote(60, 0), codeNote(64, 1, { velocity: 90 })];

    vi.mocked(executeNoteCode).mockResolvedValue(codeExecSuccess(notes));

    const result = await createClip({
      slot: "0/0",
      code: "return [{ pitch: 60, start: 0, duration: 1, velocity: 100 }]",
    });

    expect(executeNoteCode).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        _id: "live_set/tracks/0/clip_slots/0/clip",
      }),
      "return [{ pitch: 60, start: 0, duration: 1, velocity: 100 }]",
      "session",
      0,
      1,
      0,
    );

    // applyNotesToClip should have been called (remove + add)
    expect(clip.call).toHaveBeenCalledWith(
      "remove_notes_extended",
      0,
      128,
      // Window varies with clip length; clip-notes.test.ts pins it exactly.
      expect.any(Number),
      expect.any(Number),
    );
    expect(clip.call).toHaveBeenCalledWith("add_new_notes", {
      notes: notes.map(toLiveApiNote),
    });

    // noteCount should be updated from getClipNoteCount
    const resultObj = result as { noteCount?: number };

    expect(resultObj.noteCount).toBe(2);
  });

  it("says code's notes landed when Live throws after them", async () => {
    const { clipsByScene } = setupSessionCodeExecMocks([0]);
    const clip = clipsByScene.get(0) as RegisteredMockObject;
    let added = false;

    clip.call.mockImplementation((method: string) => {
      if (method === "get_notes_extended" && added) {
        throw new Error("Live failed");
      }

      added ||= method === "add_new_notes";

      return JSON.stringify({ notes: [] });
    });
    vi.mocked(executeNoteCode).mockResolvedValue(
      codeExecSuccess([codeNote(60, 0)]),
    );

    const result = await createClip({ slot: "0/0", code: "x" });

    expect((result as { detail?: string }).detail).toMatch(
      /^Live failed; already changed: clip created, .*notes$/,
    );
  });

  it("should report a code failure on the created clip's entry", async () => {
    setupSessionCodeExecMocks([0]);

    vi.mocked(executeNoteCode).mockResolvedValue(
      codeExecFailure("TypeError: notes.map is not a function"),
    );

    const result = await createClip({
      slot: "0/0",
      code: "return notes.map(invalid)",
    });

    // The clip exists, so its entry carries the failure; no warning
    expect(capturedWarnings()).toStrictEqual([]);

    const resultObj = result as { id?: string; detail?: string };

    expect(resultObj.id).toBeDefined();
    expect(resultObj.detail).toBe(
      "code failed: TypeError: notes.map is not a function",
    );
  });

  it("should report duplicate notes dropped from code on the created clip's entry", async () => {
    mockCodeNotes([codeNote(60, 0), codeNote(60, 0)]);

    const result = await createClip({ slot: "0/0", code: "return notes" });

    expect(capturedWarnings()).toStrictEqual([]);
    expect(result).toStrictEqual({
      id: expect.any(String),
      path: "t0/s0",
      noteCount: 1,
      detail: "dropped 1 duplicate note at the same pitch and start",
    });
  });

  it("should report notes Live cut short from the code's overlaps", async () => {
    mockCodeNotes(
      [codeNote(60, 0, { duration: 2 }), codeNote(60, 1, { duration: 2 })],
      true,
    );

    const result = await createClip({ slot: "0/0", code: "return notes" });

    expect(result).toStrictEqual({
      id: expect.any(String),
      path: "t0/s0",
      noteCount: 2,
      detail: "1 note shortened by the next note at the same pitch",
    });
  });

  it("should leave overlaps in notes the code replaced unsaid", async () => {
    mockCodeNotes([codeNote(60, 0), codeNote(64, 1)], true);

    const result = await createClip({
      slot: "0/0",
      notes: "n/2 C3 1|1,2",
      code: "return notes",
    });

    expect(result).not.toHaveProperty("detail");
  });

  it("should apply code to multiple created clips", async () => {
    const { clipsByScene } = setupSessionCodeExecMocks([0, 1]);
    const firstClip = clipsByScene.get(0);
    const secondClip = clipsByScene.get(1);

    expect(firstClip).toBeDefined();
    expect(secondClip).toBeDefined();

    if (firstClip == null || secondClip == null) {
      throw new Error("Expected clip handles for scenes 0 and 1");
    }

    setupNoteTrackingMock([firstClip, secondClip]);

    vi.mocked(executeNoteCode).mockResolvedValue(
      codeExecSuccess([codeNote(48, 0, { duration: 2, velocity: 110 })]),
    );

    const result = await createClip({
      slot: "0/0, 0/1",
      code: "return [{ pitch: 48, start: 0, duration: 2, velocity: 110 }]",
    });

    expect(executeNoteCode).toHaveBeenCalledTimes(2);

    const results = result as Array<{ noteCount?: number }>;

    expect(results).toHaveLength(2);
    expect(results[0]?.noteCount).toBe(1);
    expect(results[1]?.noteCount).toBe(1);
  });

  it("should not call executeNoteCode when code is not provided", async () => {
    setupSessionCodeExecMocks([0]);

    await createClip({
      slot: "0/0",
      notes: "C4 1|1",
    });

    expect(executeNoteCode).not.toHaveBeenCalled();
  });
});
