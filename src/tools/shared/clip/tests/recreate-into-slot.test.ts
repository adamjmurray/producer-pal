// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { beforeEach, describe, expect, it, vi } from "vitest";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import { changedNothing } from "#src/shared/max/v8-warning-capture.ts";
import {
  lookupMockObject,
  mockNonExistentObjects,
  registerMockObject,
} from "#src/test/mocks/mock-registry.ts";
import { copyClipToSlot } from "#src/tools/shared/clip/copy-clip-to-slot.ts";
import { recreateClipInSlot } from "#src/tools/shared/clip/recreate-clip.ts";
import { recreateIntoSlot } from "#src/tools/shared/clip/recreate-into-slot.ts";
import { provedUnchangedRequest } from "#src/tools/shared/write-pipeline/tests/helpers/proved-unchanged-request.ts";
import { registerTrackSlots } from "./track-slots-test-helpers.ts";

vi.mock(import("#src/tools/shared/clip/copy-clip-to-slot.ts"), () => ({
  copyClipToSlot: vi.fn(),
}));
vi.mock(import("#src/tools/shared/clip/recreate-clip.ts"), () => ({
  recreateClipInSlot: vi.fn(),
}));

/**
 * A track whose slot 0 holds the clip being replaced, followed by the given
 * slots. Slot 0 is the destination.
 * @param otherSlotHasClip - has_clip for each slot after the destination
 */
function registerTrack(otherSlotHasClip: number[]): void {
  registerTrackSlots([1, ...otherSlotHasClip]);
}

/**
 * Re-creates a clip into the occupied slot 0, with the copy onto it refused.
 * @returns The call, for expect().toThrow
 */
function recreateWithCopyRefused(): () => void {
  vi.mocked(recreateClipInSlot).mockReturnValue(LiveAPI.from("id built"));
  vi.mocked(copyClipToSlot).mockImplementation(() => {
    throw new Error("Live says no");
  });

  return () =>
    recreateIntoSlot(
      LiveAPI.from("id source"),
      { trackIndex: 0, sceneIndex: 0 },
      LiveAPI.from(livePath.track(0).clipSlot(0)),
      {},
      [],
    );
}

/** Makes Live refuse to delete the clip built in slot 1. */
function refuseDelete(): void {
  (
    lookupMockObject("slot1") as { methods: Record<string, () => void> }
  ).methods.delete_clip = () => {
    throw new Error("delete says no");
  };
}

describe("recreateIntoSlot when the copy onto the destination throws", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("deletes the clip built in a free slot before the throw goes on", () => {
    registerTrack([0]);

    expect(recreateWithCopyRefused()).toThrow("Live says no");
    expect(lookupMockObject("slot1")?.call).toHaveBeenCalledWith("delete_clip");
  });

  it("goes on with the copy's error when the delete throws and the clip is gone", () => {
    mockNonExistentObjects();
    registerTrack([0]);
    refuseDelete();

    expect(recreateWithCopyRefused()).toThrow(/^Live says no$/);
  });

  it("names the clip it couldn't delete, with the copy's error", () => {
    registerTrack([0]);
    refuseDelete();
    registerMockObject("stray", {
      path: livePath.track(0).clipSlot(1).clip(),
      type: "Clip",
    });

    expect(recreateWithCopyRefused()).toThrow(
      "Live says no; couldn't delete the clip built at t0/s1, it is still there",
    );
  });

  it("names the clip when it can't be read back either", () => {
    registerTrack([0]);
    refuseDelete();

    const exists = vi.spyOn(LiveAPI.prototype, "exists");

    exists.mockImplementation(() => {
      throw new Error("read says no");
    });

    expect(recreateWithCopyRefused()).toThrow(
      "Live says no; couldn't delete the clip built at t0/s1, it is still there",
    );
    exists.mockRestore();
  });

  it("removes the temp scene when no slot is free", () => {
    registerTrack([1]);

    const liveSet = lookupMockObject("live-set");

    expect(recreateWithCopyRefused()).toThrow("Live says no");
    expect(liveSet?.call).toHaveBeenCalledWith("create_scene", -1);
    expect(liveSet?.call).toHaveBeenCalledWith("delete_scene", 2);
  });
});

describe("recreateIntoSlot: whether a failure changed the Set", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(recreateClipInSlot).mockImplementation(() => {
      throw new Error("notes failed");
    });
  });

  /**
   * Re-create into slot 0 in a request whose write otherwise proved it
   * changed nothing.
   * @returns Whether the request changed nothing
   */
  function verdictOfRecreate(): boolean {
    const capture = provedUnchangedRequest();
    const outcome = recreateIntoSlot(
      LiveAPI.from("id source"),
      { trackIndex: 0, sceneIndex: 0 },
      LiveAPI.from(livePath.track(0).clipSlot(0)),
      {},
      [],
    );

    expect(outcome.ok).toBe(false);

    return changedNothing(capture);
  }

  it("may have changed something when an incomplete clip is left in the empty slot", () => {
    registerTrackSlots([0]);
    registerMockObject("partial", {
      path: livePath.track(0).clipSlot(0).clip(),
      type: "Clip",
    });

    expect(verdictOfRecreate()).toBe(false);
  });

  it("changed nothing when the create made no clip", () => {
    mockNonExistentObjects();
    registerTrackSlots([0]);

    expect(verdictOfRecreate()).toBe(true);
  });

  it("may have changed something when a clip built in a free slot stays", () => {
    registerTrack([0]);
    refuseDelete();
    registerMockObject("stray", {
      path: livePath.track(0).clipSlot(1).clip(),
      type: "Clip",
    });

    const capture = provedUnchangedRequest();

    expect(recreateWithCopyRefused()).toThrow("it is still there");
    expect(changedNothing(capture)).toBe(false);
  });
});

describe("recreateIntoSlot when the copy lands and its cleanup throws", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(recreateClipInSlot).mockReturnValue(LiveAPI.from("id built"));
    vi.mocked(copyClipToSlot).mockReturnValue(LiveAPI.from("id landed"));
  });

  /**
   * Re-creates into the occupied slot 0 with the copy landing.
   * @param losses - What the re-create lost, added to
   * @returns The outcome
   */
  function recreate(losses: string[]): ReturnType<typeof recreateIntoSlot> {
    return recreateIntoSlot(
      LiveAPI.from("id source"),
      { trackIndex: 0, sceneIndex: 0 },
      LiveAPI.from(livePath.track(0).clipSlot(0)),
      {},
      losses,
    );
  }

  it("still reports the copy, and names the clip it couldn't delete", () => {
    registerTrack([0]);
    refuseDelete();
    registerMockObject("stray", {
      path: livePath.track(0).clipSlot(1).clip(),
      type: "Clip",
    });

    const losses: string[] = [];
    const capture = provedUnchangedRequest();
    const outcome = recreate(losses);

    expect(outcome).toStrictEqual({
      ok: true,
      clip: expect.objectContaining({ id: "landed" }),
      overwrote: true,
    });
    expect(losses).toStrictEqual([
      "couldn't delete the clip built at t0/s1, it is still there",
    ]);
    expect(changedNothing(capture)).toBe(false);
  });

  it("says nothing of the built clip when the delete throws and it is gone", () => {
    mockNonExistentObjects();
    registerTrack([0]);
    refuseDelete();

    const losses: string[] = [];

    expect(recreate(losses).ok).toBe(true);
    expect(losses).toStrictEqual([]);
  });
});
