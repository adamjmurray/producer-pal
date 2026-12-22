// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { beforeEach, describe, expect, it, vi } from "vitest";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import {
  type RegisteredMockObject,
  registerMockObject,
} from "#src/test/mocks/mock-registry.ts";
import {
  openScratchSlot,
  removeSessionClip,
  removeTempArrangementClip,
} from "#src/tools/shared/arrangement/helpers/scratch-clips.ts";
import { copyClipToSlot } from "#src/tools/shared/clip/copy-clip-to-slot.ts";
import {
  PartialRecreateError,
  recreateClip,
} from "#src/tools/shared/clip/recreate-clip.ts";
import { withPlayableSource, type PlayableSource } from "../range-source.ts";

vi.mock(
  import("#src/tools/shared/arrangement/helpers/scratch-clips.ts"),
  async (importOriginal) => ({
    ...(await importOriginal()),
    openScratchSlot: vi.fn(),
    removeSessionClip: vi.fn(),
    removeTempArrangementClip: vi.fn(),
  }),
);
vi.mock(import("#src/tools/shared/clip/copy-clip-to-slot.ts"), () => ({
  copyClipToSlot: vi.fn(),
  clipOverwriteNote: vi.fn(),
  clipCopyBlocker: vi.fn(),
}));
vi.mock(
  import("#src/tools/shared/clip/recreate-clip.ts"),
  async (importOriginal) => ({
    ...(await importOriginal()),
    recreateClip: vi.fn(),
  }),
);

const SCRATCH = { slot: { id: "scratch_slot" } } as unknown as ReturnType<
  typeof openScratchSlot
>;

/**
 * @param source - The clip the range is cut from
 * @param toTakeLane - Whether the copy goes to a take lane
 * @returns The request
 */
function requestFor(source: LiveAPI, toTakeLane: boolean): PlayableSource {
  return {
    source,
    track: LiveAPI.from(livePath.track(0)),
    clearBeats: 32,
    toTakeLane,
    losses: [],
    report: vi.fn(),
    context: {},
  };
}

/**
 * @param props - Property overrides
 * @returns A session MIDI clip that carries envelopes
 */
function sessionClip(props: Record<string, unknown> = {}): LiveAPI {
  registerMockObject("session_clip", {
    path: livePath.track(0).clipSlot(2).clip(),
    type: "Clip",
    properties: { is_arrangement_clip: 0, is_midi_clip: 1, ...props },
  });

  return LiveAPI.from("session_clip");
}

/**
 * Make the copy to the scratch slot land as "scratch_copy".
 * @returns The registered copy
 */
function mockScratchCopy(): RegisteredMockObject {
  const scratchCopy = registerMockObject("scratch_copy", {
    path: livePath.track(0).clipSlot(9).clip(),
    type: "Clip",
  });

  vi.mocked(copyClipToSlot).mockReturnValue(
    LiveAPI.from(scratchCopy.id) as LiveAPI,
  );

  return scratchCopy;
}

describe("withPlayableSource", () => {
  beforeEach(() => {
    registerMockObject("live_set/tracks/0", { path: livePath.track(0) });
    vi.mocked(openScratchSlot).mockReturnValue(SCRATCH);
  });

  it("hands over a source that needs no stand-in as it is", () => {
    const source = sessionClip({ has_envelopes: 0 });
    const use = vi.fn(() => "cut");

    expect(withPlayableSource(requestFor(source, true), use)).toBe("cut");
    expect(use).toHaveBeenCalledWith(source, 0);
    expect(openScratchSlot).not.toHaveBeenCalled();
  });

  it("leaves a session clip's envelopes to the caller's stamping on the main lane", () => {
    const source = sessionClip({ has_envelopes: 1 });
    const use = vi.fn();

    withPlayableSource(requestFor(source, false), use);

    expect(use).toHaveBeenCalledWith(source, 0);
    expect(openScratchSlot).not.toHaveBeenCalled();
  });

  it("cuts a take-lane copy of a session clip from a scratch copy with no envelopes", () => {
    const source = sessionClip({ has_envelopes: 1 });

    const scratchCopy = mockScratchCopy();
    const request = requestFor(source, true);
    const use = vi.fn(() => "cut");

    expect(withPlayableSource(request, use)).toBe("cut");
    expect(scratchCopy.call).toHaveBeenCalledWith("clear_all_envelopes");
    expect(use).toHaveBeenCalledWith(
      expect.objectContaining({ id: "scratch_copy" }),
      0,
    );
    expect(removeSessionClip).toHaveBeenCalledWith(SCRATCH, request.report);
  });

  it("removes the scratch copy when the cut throws", () => {
    mockScratchCopy();

    expect(() =>
      withPlayableSource(
        requestFor(sessionClip({ has_envelopes: 1 }), true),
        () => {
          throw new Error("cut failed");
        },
      ),
    ).toThrow("cut failed");
    expect(removeSessionClip).toHaveBeenCalledOnce();
  });

  it("refuses, and removes the scratch slot, when Live made no scratch copy", () => {
    vi.mocked(copyClipToSlot).mockReturnValue(null);

    expect(() =>
      withPlayableSource(
        requestFor(sessionClip({ has_envelopes: 1 }), true),
        vi.fn(),
      ),
    ).toThrow("Live made no scratch copy of the clip");
    expect(removeSessionClip).toHaveBeenCalledOnce();
  });
});

describe("withPlayableSource for a take-lane clip", () => {
  const laneClip = (): LiveAPI => {
    registerMockObject("lane_clip", {
      path: livePath.track(0).takeLane(0).arrangementClip(0),
      type: "Clip",
    });

    return LiveAPI.from("lane_clip");
  };

  beforeEach(() => {
    registerMockObject("live_set/tracks/0", { path: livePath.track(0) });
  });

  it("cuts from a stand-in past the copy, and removes it afterwards", () => {
    const standIn = registerMockObject("stand_in", {
      path: livePath.track(0).arrangementClip(4),
      type: "Clip",
      properties: { end_time: 164 },
    });

    vi.mocked(recreateClip).mockReturnValue(
      LiveAPI.from(standIn.id) as LiveAPI,
    );

    const request = requestFor(laneClip(), false);
    const use = vi.fn(() => "cut");

    expect(withPlayableSource(request, use)).toBe("cut");
    expect(recreateClip).toHaveBeenCalledWith(
      request.source,
      request.track,
      expect.toSatisfy((at: number) => at > 32),
      undefined,
      undefined,
      request.losses,
      // The stand-in's scratch trouble goes to the copy's reporter.
      expect.objectContaining({ reportScratch: request.report }),
    );
    // The cut is told where the stand-in ends, which the track's lanes may not.
    expect(use).toHaveBeenCalledWith(
      expect.objectContaining({ id: "stand_in" }),
      164,
    );
    expect(removeTempArrangementClip).toHaveBeenCalledWith(
      request.track,
      "stand_in",
      request.report,
    );
  });

  it("says a leftover on the context's reporter when the request has none", () => {
    const standIn = registerMockObject("stand_in", {
      path: livePath.track(0).arrangementClip(4),
      type: "Clip",
    });
    const reportScratch = vi.fn();

    vi.mocked(recreateClip).mockReturnValue(
      LiveAPI.from(standIn.id) as LiveAPI,
    );
    withPlayableSource(
      {
        ...requestFor(laneClip(), false),
        report: undefined,
        context: { reportScratch },
      },
      vi.fn(),
    );

    expect(removeTempArrangementClip).toHaveBeenCalledWith(
      expect.anything(),
      "stand_in",
      reportScratch,
    );
  });

  it("removes the stand-in when the cut throws", () => {
    const standIn = registerMockObject("stand_in", {
      path: livePath.track(0).arrangementClip(4),
      type: "Clip",
    });

    vi.mocked(recreateClip).mockReturnValue(
      LiveAPI.from(standIn.id) as LiveAPI,
    );

    expect(() =>
      withPlayableSource(requestFor(laneClip(), true), () => {
        throw new Error("cut failed");
      }),
    ).toThrow("cut failed");
    expect(removeTempArrangementClip).toHaveBeenCalledOnce();
  });

  it("removes a stand-in that was only half filled, and says so", () => {
    const half = registerMockObject("half_clip", {
      path: livePath.track(0).arrangementClip(4),
      type: "Clip",
    });

    vi.mocked(recreateClip).mockImplementation(() => {
      throw new PartialRecreateError(
        "notes failed",
        LiveAPI.from(half.id) as LiveAPI,
      );
    });

    const use = vi.fn();

    expect(() => withPlayableSource(requestFor(laneClip(), true), use)).toThrow(
      "couldn't read the range off the take-lane clip: notes failed",
    );
    expect(use).not.toHaveBeenCalled();
    expect(removeTempArrangementClip).toHaveBeenCalledWith(
      expect.anything(),
      "half_clip",
      expect.anything(),
    );
  });

  it("says a stand-in that couldn't be made, with nothing to remove", () => {
    vi.mocked(recreateClip).mockImplementation(() => {
      throw new Error("Live created no clip");
    });

    expect(() =>
      withPlayableSource(requestFor(laneClip(), true), vi.fn()),
    ).toThrow(
      "couldn't read the range off the take-lane clip: Live created no clip",
    );
    expect(removeTempArrangementClip).not.toHaveBeenCalled();
  });
});
