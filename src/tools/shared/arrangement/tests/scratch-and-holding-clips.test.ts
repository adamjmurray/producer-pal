// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { beforeEach, describe, expect, it, vi } from "vitest";
import { LiveAPI as MockLiveAPI } from "#src/test/mocks/mock-live-api.ts";
import {
  mockContext,
  setupArrangementClip,
  setupClip,
  setupClipSlot,
  setupLiveSet,
  setupTrackWithQueuedMethods,
  setupScene,
} from "./helpers/arrangement-mock-objects.ts";
import {
  createAndDeleteTempClip,
  createAudioClipInSession,
} from "../helpers/scratch-clips.ts";
import { createShortenedClipInHolding } from "../arrangement-holding-clip.ts";
import { moveClipFromHolding } from "../arrangement-duplicate-workaround.ts";

beforeEach(() => {
  vi.clearAllMocks();
});

describe("createAudioClipInSession", () => {
  // Max hands a one-element list back as a bare value, so create_scene answers
  // with either shape and both have to name the same scene.
  it.each([
    ["an id list", (): unknown => ["id", "2"]],
    ["a bare id string", (): unknown => "id 2"],
  ])(
    "creates a new scene when the last one is not empty, from %s",
    (_label, createScene) => {
      const liveSetMock = setupLiveSet({
        properties: {
          scenes: ["id", "1"],
        },
        methods: {
          create_scene: createScene,
        },
      });

      setupScene("1", 0, {
        properties: {
          is_empty: 0,
        },
      });

      // Override get mock so "scenes" returns updated list after create_scene
      let scenesCallCount = 0;
      const originalGetImpl = liveSetMock.get.getMockImplementation();

      liveSetMock.get.mockImplementation((prop: string) => {
        if (prop === "scenes") {
          scenesCallCount++;

          if (scenesCallCount > 1) {
            return ["id", "1", "id", "2"];
          }

          return ["id", "1"];
        }

        return originalGetImpl?.(prop) ?? [0];
      });

      const track = setupTrackWithQueuedMethods(0, {});

      const clipSlot = setupClipSlot(0, 1, {
        methods: {
          create_audio_clip: () => null,
        },
      });

      setupClip("session-clip", {
        path: "live_set tracks 0 clip_slots 1 clip",
      });

      const result = createAudioClipInSession(
        track,
        8,
        "/tmp/test-silence.wav",
      );

      expect(liveSetMock.call).toHaveBeenCalledWith("create_scene", 1);
      expect(clipSlot.call).toHaveBeenCalledWith(
        "create_audio_clip",
        "/tmp/test-silence.wav",
      );
      expect(result.clip).toBeDefined();
      expect(result.slot).toBeDefined();
    },
  );

  it("throws a descriptive error when the set has no scenes", () => {
    // With no scenes, sceneIds.at(-1) is undefined and the assertion must throw
    // with the "last scene ID" label (not a blank message).
    setupLiveSet({ properties: { scenes: [] } });
    const track = setupTrackWithQueuedMethods(0, {});

    expect(() =>
      createAudioClipInSession(track, 8, "/tmp/test-silence.wav"),
    ).toThrow(/last scene ID/);
  });
});

describe("createAndDeleteTempClip", () => {
  it("throws when create_midi_clip answers with something that is not a clip", () => {
    // Live answers a refused create_midi_clip with the Live Set (id 1), never
    // undefined — an unchecked id here would hand delete_clip the Live Set.
    const track = setupTrackWithQueuedMethods(0, {
      create_midi_clip: [["id", "1"]],
      delete_clip: [null],
    });

    expect(() =>
      createAndDeleteTempClip(track, 0, 4, true, mockContext),
    ).toThrow(/Live created no clip/);

    expect(track.call).not.toHaveBeenCalledWith(
      "delete_clip",
      expect.anything(),
    );
  });
});

describe("createShortenedClipInHolding", () => {
  /**
   * Set up standard mocks for a shortening test.
   * @param opts - Shortening configuration
   * @param opts.loopEnd - Loop end position
   * @param opts.holdingEndTime - Holding clip end time
   * @returns Source clip and track mocks
   */
  function setupShorteningMocks(opts: {
    loopEnd: number;
    holdingEndTime: number;
  }) {
    const sourceClip = setupArrangementClip("100", 0, {
      loop_start: 0,
      loop_end: opts.loopEnd,
    });
    const track = setupTrackWithQueuedMethods(0, {
      duplicate_clip_to_arrangement: [["id", "200"]],
      create_midi_clip: [["id", "300"]],
      delete_clip: [null],
    });

    setupClip("200", {
      properties: { end_time: opts.holdingEndTime },
    });
    setupClip("300", {});

    return { sourceClip, track };
  }

  it("duplicates clip to holding area and shortens to target length", () => {
    const { sourceClip, track } = setupShorteningMocks({
      loopEnd: 16,
      holdingEndTime: 1016,
    });

    const result = createShortenedClipInHolding(
      sourceClip,
      track,
      8,
      1000,
      true,
      mockContext,
    );

    expect(track.call).toHaveBeenNthCalledWith(
      1,
      "duplicate_clip_to_arrangement",
      "id 100",
      1000,
    );
    expect(track.call).toHaveBeenNthCalledWith(2, "create_midi_clip", 1008, 9);
    expect(track.call).toHaveBeenNthCalledWith(3, "delete_clip", "id 300");
    expect(result).toStrictEqual({
      holdingClipId: "200",
      holdingClip: expect.any(MockLiveAPI),
    });
    expect(result.holdingClip.id).toBe("200");
  });

  it("removes the holding copy when shortening it fails", () => {
    const sourceClip = setupArrangementClip("100", 0, {
      loop_start: 0,
      loop_end: 16,
    });
    const track = setupTrackWithQueuedMethods(0, {
      duplicate_clip_to_arrangement: [["id", "200"]],
      // Live makes no temp clip, so the trim throws.
      create_midi_clip: [["id", "0"]],
      delete_clip: [null],
    });

    setupClip("200", { properties: { end_time: 1016 } });

    expect(() =>
      createShortenedClipInHolding(
        sourceClip,
        track,
        8,
        1000,
        true,
        mockContext,
      ),
    ).toThrow("Live created no clip");
    // The caller never gets its id, so it goes here.
    expect(track.call).toHaveBeenCalledWith("delete_clip", "id 200");
  });

  it("calculates temp clip length correctly for different target lengths", () => {
    const { sourceClip, track } = setupShorteningMocks({
      loopEnd: 32,
      holdingEndTime: 2032,
    });

    createShortenedClipInHolding(
      sourceClip,
      track,
      12,
      2000,
      true,
      mockContext,
    );

    expect(track.call).toHaveBeenNthCalledWith(2, "create_midi_clip", 2012, 21);
  });

  // Live rounds clip times: a temp clip ending where the copy does can stop a
  // hair short, and leaves that hair behind as a clip.
  it("trims past the end of a copy of odd length", () => {
    const { sourceClip, track } = setupShorteningMocks({
      loopEnd: 8.0573,
      holdingEndTime: 128.0573,
    });

    createShortenedClipInHolding(sourceClip, track, 4, 120, true, mockContext);

    const [, start, length] = vi
      .mocked(track.call)
      .mock.calls.find(([name]) => name === "create_midi_clip") as [
      string,
      number,
      number,
    ];

    expect(start).toBe(124);
    expect(start + length).toBeCloseTo(129.0573, 9);
  });

  it("does not create a temp clip when the holding copy is already the target length", () => {
    // holdingAreaStart 1000 + targetLength 8 = 1008 exactly equals the holding
    // copy's end_time, so tempLength is 0 and the truncation step must be skipped.
    const { sourceClip, track } = setupShorteningMocks({
      loopEnd: 16,
      holdingEndTime: 1008,
    });

    createShortenedClipInHolding(sourceClip, track, 8, 1000, true, mockContext);

    expect(track.call).not.toHaveBeenCalledWith(
      "create_midi_clip",
      expect.anything(),
      expect.anything(),
    );
  });

  it("creates audio clip in session for audio clip shortening", () => {
    const sourceClip = setupArrangementClip("100", 0, {
      loop_start: 0,
      loop_end: 16,
    });
    const track = setupTrackWithQueuedMethods(0, {
      duplicate_clip_to_arrangement: [
        ["id", "200"],
        ["id", "500"],
      ],
      delete_clip: [null],
    });

    setupClip("200", {
      properties: {
        end_time: 1016,
      },
    });

    setupLiveSet({
      properties: {
        scenes: ["id", "1", "id", "2"],
        signature_numerator: 4,
        signature_denominator: 4,
      },
    });
    setupScene("1", 0, {
      properties: {
        is_empty: 0,
      },
    });
    setupScene("2", 1, {
      properties: {
        is_empty: 1,
      },
    });

    const clipSlot = setupClipSlot(0, 1, {
      methods: {
        create_audio_clip: () => null,
        delete_clip: () => null,
      },
    });

    const sessionClip = setupClip("400", {
      path: "live_set tracks 0 clip_slots 1 clip",
    });

    const result = createShortenedClipInHolding(
      sourceClip,
      track,
      8,
      1000,
      false,
      mockContext,
    );

    expect(track.call).toHaveBeenNthCalledWith(
      1,
      "duplicate_clip_to_arrangement",
      "id 100",
      1000,
    );
    expect(clipSlot.call).toHaveBeenNthCalledWith(
      1,
      "create_audio_clip",
      "/tmp/test-silence.wav",
    );

    expect(sessionClip.set).toHaveBeenCalledWith("warping", 1);
    expect(sessionClip.set).toHaveBeenCalledWith("looping", 1);
    expect(sessionClip.set).toHaveBeenCalledWith("loop_end", 9);

    expect(track.call).toHaveBeenNthCalledWith(
      2,
      "duplicate_clip_to_arrangement",
      "id 400",
      1008,
    );
    expect(clipSlot.call).toHaveBeenNthCalledWith(2, "delete_clip");
    expect(track.call).toHaveBeenNthCalledWith(3, "delete_clip", "id 500");

    expect(result).toStrictEqual({
      holdingClipId: "200",
      holdingClip: expect.any(MockLiveAPI),
    });
  });

  it("throws when dup-to-holding silently fails", () => {
    // Without protection, the caller would silently use id 0, producing a
    // missing copy that downstream code treats as real.
    const sourceClip = setupArrangementClip("100", 0, {
      loop_start: 0,
      loop_end: 16,
    });
    const track = setupTrackWithQueuedMethods(0, {
      duplicate_clip_to_arrangement: [["id", 0]],
    });

    expect(() =>
      createShortenedClipInHolding(
        sourceClip,
        track,
        8,
        1000,
        true,
        mockContext,
      ),
    ).toThrow("Live made no working copy of clip");

    // Trim step should never run because the holding copy was not created.
    expect(track.call).not.toHaveBeenCalledWith(
      "create_midi_clip",
      expect.anything(),
      expect.anything(),
    );
  });
});

describe("moveClipFromHolding", () => {
  it("duplicates holding clip to target position and cleans up", () => {
    const track = setupTrackWithQueuedMethods(0, {
      duplicate_clip_to_arrangement: [["id", "400"]],
      delete_clip: [null],
    });

    const result = moveClipFromHolding("200", track, 500, true, mockContext);

    expect(track.call).toHaveBeenNthCalledWith(
      1,
      "duplicate_clip_to_arrangement",
      "id 200",
      500,
    );
    expect(track.call).toHaveBeenNthCalledWith(2, "delete_clip", "id 200");
    expect(result).toBeInstanceOf(MockLiveAPI);
    expect(result.id).toBe("400");
  });

  it("works with different holding clip IDs and positions", () => {
    const track = setupTrackWithQueuedMethods(2, {
      duplicate_clip_to_arrangement: [["id", "999"]],
      delete_clip: [null],
    });

    moveClipFromHolding("777", track, 1234, true, mockContext);

    expect(track.call).toHaveBeenNthCalledWith(
      1,
      "duplicate_clip_to_arrangement",
      "id 777",
      1234,
    );
    expect(track.call).toHaveBeenNthCalledWith(2, "delete_clip", "id 777");
  });

  it("throws and leaves holding clip intact when final dup silently fails", () => {
    // If the final dup returns ["id", 0], deleting the holding copy would
    // destroy the only surviving copy of the source content. Verify the
    // throw fires before the holding cleanup runs.
    const track = setupTrackWithQueuedMethods(0, {
      duplicate_clip_to_arrangement: [["id", 0]],
      delete_clip: [null],
    });

    expect(() =>
      moveClipFromHolding("200", track, 500, true, mockContext),
    ).toThrow("Live made no final copy of the clip from its working copy");

    expect(track.call).not.toHaveBeenCalledWith("delete_clip", "id 200");
  });
});
