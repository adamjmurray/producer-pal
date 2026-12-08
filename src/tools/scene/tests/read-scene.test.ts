// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { type ZodType } from "zod";
import { children, expectedClip } from "#src/test/mocks/mock-live-api.ts";
import {
  mockNonExistentObjects,
  registerMockObject,
} from "#src/test/mocks/mock-registry.ts";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import { LIVE_API_WARP_MODE_TEXTURE, WARP_MODE } from "#src/tools/constants.ts";
import {
  createTestNote,
  setupMidiClipMock,
} from "#src/tools/clip/read/tests/read-clip-test-helpers.ts";
import { toolDefReadScene } from "../read-scene.def.ts";
import { readOneScene } from "../read-scene.ts";
import { capturedWarnings } from "#src/shared/max/v8-warning-capture.ts";

// Helper to create default Scene mock config
const defaultSceneConfig = (overrides: Record<string, unknown> = {}) => ({
  name: "",
  color: 0,
  is_empty: 0,
  is_triggered: 0,
  tempo: 120,
  tempo_enabled: 1,
  time_signature_numerator: 4,
  time_signature_denominator: 4,
  time_signature_enabled: 1,
  ...overrides,
});

function setupLiveSetTracks(trackIds: string[]): void {
  registerMockObject("live_set", {
    path: livePath.liveSet,
    type: "Song",
    properties: {
      tracks: trackIds.length > 0 ? children(...trackIds) : [],
    },
  });

  for (const [index, trackId] of trackIds.entries()) {
    registerMockObject(trackId, {
      path: livePath.track(index),
      type: "Track",
      properties: {
        has_midi_input: 1,
        // Distinct per track, so a clip's trackName has to come from its own
        // track rather than any track that happened to be read
        name: `Track ${index}`,
      },
    });
  }
}

function setupScene(
  sceneId: string,
  sceneIndex: number,
  sceneProperties: Record<string, unknown> = defaultSceneConfig(),
): void {
  registerMockObject(sceneId, {
    path: livePath.scene(sceneIndex),
    type: "Scene",
    properties: sceneProperties,
  });
}

function setupSessionClip(
  clipId: string,
  trackIndex: number,
  sceneIndex: number,
  properties?: Record<string, unknown>,
): void {
  registerMockObject(clipId, {
    path: livePath.track(trackIndex).clipSlot(sceneIndex).clip(),
    type: "Clip",
    ...(properties && { properties }),
  });
}

function setupSceneWithAudioClip(): void {
  setupLiveSetTracks(["track1"]);
  setupScene("scene_warp", 0, defaultSceneConfig({ name: "Warp Scene" }));
  setupSessionClip("clip_warp", 0, 0, {
    is_midi_clip: 0,
    sample_length: 88200,
    sample_rate: 44100,
    warping: 1,
    warp_mode: LIVE_API_WARP_MODE_TEXTURE,
  });
}

describe("readOneScene", () => {
  it("returns scene information when a valid scene exists", () => {
    setupLiveSetTracks([]);
    setupScene("scene1", 0, defaultSceneConfig({ name: "Test Scene" }));

    const result = readOneScene({ sceneIndex: 0 });

    expect(result).toStrictEqual({
      id: "scene1",
      path: "s0",
      name: "Test Scene",
      clipCount: 0,
      tempo: 120,
      timeSignature: "4/4",
    });
  });

  it("throws when no scene exists", () => {
    registerMockObject("0", {
      path: livePath.scene(99),
      type: "Scene",
    });

    expect(() => readOneScene({ sceneIndex: 99 })).toThrow('no scene at "s99"');
  });

  it("handles disabled tempo and time signature", () => {
    setupLiveSetTracks([]);
    setupScene(
      "scene2",
      1,
      defaultSceneConfig({
        name: "Scene with Disabled Properties",
        color: 65280,
        is_empty: 1,
        is_triggered: 1,
        tempo: -1,
        tempo_enabled: 0,
        time_signature_numerator: -1,
        time_signature_denominator: -1,
        time_signature_enabled: 0,
      }),
    );

    const result = readOneScene({ sceneIndex: 1 });

    expect(result).toStrictEqual({
      id: "scene2",
      path: "s1",
      name: "Scene with Disabled Properties",
      clipCount: 0,
      triggered: true,
    });
  });

  it("handles unnamed scenes by showing just the scene number", () => {
    setupLiveSetTracks([]);
    setupScene("scene3", 2, defaultSceneConfig());

    const result = readOneScene({ sceneIndex: 2 });

    expect(result).toStrictEqual({
      id: "scene3",
      path: "s2",
      name: "3",
      clipCount: 0,
      tempo: 120,
      timeSignature: "4/4",
    });
  });

  it("reports an all-digit scene name as a string", () => {
    setupLiveSetTracks([]);
    setupScene("scene4", 0, defaultSceneConfig({ name: 5678 }));

    const result = readOneScene({ sceneIndex: 0 });

    expect(result.name).toBe("5678");
  });

  it("returns clipCount when not including clip details", () => {
    setupLiveSetTracks(["track1", "track2", "track3"]);
    setupScene(
      "scene_0",
      0,
      defaultSceneConfig({ name: "Scene with 2 Clips" }),
    );
    setupSessionClip("clip_0_0", 0, 0);
    setupSessionClip("clip_1_0", 1, 0);
    registerMockObject("0", {
      path: livePath.track(2).clipSlot(0).clip(),
      type: "Clip",
    });

    const result = readOneScene({ sceneIndex: 0 });

    expect(result).toStrictEqual({
      id: "scene_0",
      path: "s0",
      name: "Scene with 2 Clips",
      clipCount: 2,
      tempo: 120,
      timeSignature: "4/4",
    });
  });

  it("includes the scene color only when color is requested", () => {
    setupLiveSetTracks([]);
    setupScene(
      "scene_c",
      0,
      defaultSceneConfig({ name: "Colored", color: 65280 }),
    );

    const withColor = readOneScene({ sceneIndex: 0, include: ["color"] });
    const withoutColor = readOneScene({ sceneIndex: 0 });

    expect(withColor.color).toBe("#00FF00");
    expect(withoutColor).not.toHaveProperty("color");
  });

  it("filters empty clip slots and suppresses their per-clip warnings", () => {
    setupLiveSetTracks(["track1", "track2"]);
    setupScene("scene_f", 0, defaultSceneConfig({ name: "Filtered" }));
    setupSessionClip("clip_0_0", 0, 0);
    // track 1's slot is empty (non-existent clip)
    registerMockObject("0", {
      path: livePath.track(1).clipSlot(0).clip(),
      type: "Clip",
    });

    const result = readOneScene({ sceneIndex: 0, include: ["clips"] });

    expect(result.clips).toHaveLength(1);
    expect(capturedWarnings()).not.toContainEqual(
      expect.stringContaining("no clip at trackIndex"),
    );
  });

  it("includes clip information when includeClips is true", () => {
    setupLiveSetTracks(["track1", "track2"]);
    setupScene("scene_0", 0, defaultSceneConfig({ name: "Scene with Clips" }));
    setupSessionClip("clip_0_0", 0, 0);
    setupSessionClip("clip_1_0", 1, 0);

    const result = readOneScene({
      sceneIndex: 0,
      include: ["clips", "notes"],
    });

    expect(result).toStrictEqual({
      id: "scene_0",
      path: "s0",
      name: "Scene with Clips",
      tempo: 120,
      timeSignature: "4/4",
      clips: [
        {
          ...expectedClip({
            id: "clip_0_0",
            path: "t0/s0",
          }),
          color: undefined,
          trackName: "Track 0",
        },
        {
          ...expectedClip({
            id: "clip_1_0",
            path: "t1/s0",
          }),
          color: undefined,
          trackName: "Track 1",
        },
      ].map(({ color: _color, view: _v, ...clip }) => clip),
    });
  });

  it("writes the nested clips' notes in the request's notation", () => {
    setupLiveSetTracks(["track1"]);
    setupScene("scene_0", 0);
    setupMidiClipMock({
      clipId: "clip_0_0",
      path: livePath.track(0).clipSlot(0).clip(),
      clipProps: { signature_numerator: 3, length: 3 },
      notes: [
        createTestNote({ pitch: 64, startTime: 0 }),
        createTestNote({ pitch: 67, startTime: 2 }),
      ],
    });

    const result = readOneScene(
      { sceneIndex: 0, include: ["clips", "notes"] },
      { notation: "stark" },
    );

    expect((result.clips as Array<{ notes: string }>)[0]?.notes).toBe(
      "melody: E z G",
    );
  });

  it("passes warp through to nested clip reads", () => {
    setupSceneWithAudioClip();

    const result = readOneScene({ sceneIndex: 0, include: ["clips", "warp"] });

    expect((result.clips as Record<string, unknown>[])[0]).toStrictEqual(
      expect.objectContaining({
        warping: true,
        warpMode: WARP_MODE.TEXTURE,
        sampleLength: 88200,
        sampleRate: 44100,
      }),
    );
  });

  it("omits warp from nested clip reads when it wasn't asked for", () => {
    setupSceneWithAudioClip();

    const result = readOneScene({ sceneIndex: 0, include: ["clips"] });

    expect((result.clips as Record<string, unknown>[])[0]).not.toHaveProperty(
      "warping",
    );
  });

  it("flags a nested session clip that has envelopes", () => {
    setupLiveSetTracks(["track1"]);
    setupScene("scene_envs", 0);
    setupSessionClip("clip_envs", 0, 0, {
      is_midi_clip: 0,
      has_envelopes: 1,
    });

    const result = readOneScene({ sceneIndex: 0, include: ["clips"] });

    expect((result.clips as Record<string, unknown>[])[0]).toHaveProperty(
      "envs",
      true,
    );
  });

  it("includes all available options when '*' is used", () => {
    setupLiveSetTracks(["track1", "track2"]);
    setupScene(
      "scene_0",
      0,
      defaultSceneConfig({
        name: "Wildcard Test Scene",
        color: 65280,
        tempo: 140,
        time_signature_numerator: 3,
      }),
    );
    setupSessionClip("clip_0_0", 0, 0);
    setupSessionClip("clip_1_0", 1, 0);

    // Test with '*' - should include everything
    const resultWildcard = readOneScene({
      sceneIndex: 0,
      include: ["*"],
    });

    // Test explicit list - should produce identical result
    const resultExplicit = readOneScene({
      sceneIndex: 0,
      include: ["clips", "notes", "sample", "color", "timing", "warp"],
    });

    // Results should be identical
    expect(resultWildcard).toStrictEqual(resultExplicit);

    // Verify key properties are included
    expect(resultWildcard).toStrictEqual(
      expect.objectContaining({
        id: "scene_0",
        name: "Wildcard Test Scene",
        clips: expect.any(Array),
      }),
    );

    // Verify clips array is present
    expect(resultWildcard.clips).toHaveLength(2);
  });

  describe("id parameter", () => {
    it("reads scene by id", () => {
      setupLiveSetTracks([]);
      setupScene(
        "123",
        5,
        defaultSceneConfig({
          name: "Scene by ID",
          color: 255,
          is_triggered: 1,
          tempo: 128,
          time_signature_numerator: 3,
        }),
      );

      const result = readOneScene({ id: "123" });

      expect(result).toStrictEqual({
        id: "123",
        path: "s5",
        name: "Scene by ID",
        clipCount: 0,
        triggered: true,
        tempo: 128,
        timeSignature: "3/4",
      });
    });

    // A permanent alias, not a migration: models reach for the prefixed
    // spelling on their own, so it keeps working.
    it("still reads a scene by the sceneId alias", () => {
      setupLiveSetTracks([]);
      setupScene("123", 5, defaultSceneConfig({ name: "Scene by ID" }));

      expect(readOneScene({ sceneId: "123" })).toStrictEqual({
        clipCount: 0,
        tempo: 120,
        timeSignature: "4/4",
        id: "123",
        path: "s5",
        name: "Scene by ID",
      });
    });

    it("includes clips when reading scene by id", () => {
      setupLiveSetTracks(["track1", "track2"]);
      setupScene(
        "456",
        2,
        defaultSceneConfig({
          name: "Scene with Clips by ID",
          color: 16776960,
          tempo: 110,
        }),
      );
      setupSessionClip("clip_0_2", 0, 2);
      setupSessionClip("clip_1_2", 1, 2);

      const result = readOneScene({
        id: "456",
        include: ["clips", "notes"],
      });

      expect(result).toStrictEqual({
        id: "456",
        path: "s2",
        name: "Scene with Clips by ID",
        tempo: 110,
        timeSignature: "4/4",
        clips: [
          {
            ...expectedClip({
              id: "clip_0_2",
              path: "t0/s2",
            }),
            color: undefined,
            trackName: "Track 0",
          },
          {
            ...expectedClip({
              id: "clip_1_2",
              path: "t1/s2",
            }),
            color: undefined,
            trackName: "Track 1",
          },
        ].map(({ color: _color, view: _v, ...clip }) => clip),
      });
    });

    it("throws error when id does not exist", () => {
      mockNonExistentObjects();

      expect(() => {
        readOneScene({ id: "nonexistent" });
      }).toThrow('id "nonexistent" does not exist');
    });

    it("throws error when neither id nor sceneIndex provided", () => {
      expect(() => {
        readOneScene({});
      }).toThrow(
        'id or path is required, e.g. path: "s0"; ppal-read-live-set (include scenes) lists them',
      );
    });

    it("reads a scene by path without the tool's param names", () => {
      setupLiveSetTracks([]);
      setupScene("scene_0", 0, defaultSceneConfig({ name: "By Path" }));

      expect(readOneScene({ path: "s0" })).toHaveProperty("name", "By Path");
    });

    it.each([
      ["path", "undefined", { id: "scene_0", path: "undefined" }],
      ["sceneId", "null", { sceneId: "null", sceneIndex: 0 }],
    ])("warns, naming %s, when it names nothing", (param, value, args) => {
      setupLiveSetTracks([]);
      setupScene("scene_0", 0);

      readOneScene(args);

      expect(capturedWarnings()).toContain(`${param} "${value}" names nothing`);
    });

    it("prioritizes id over sceneIndex when both provided", () => {
      setupLiveSetTracks([]);
      setupScene(
        "789",
        7,
        defaultSceneConfig({
          name: "Priority Test Scene",
          color: 8388736, // Purple
          is_empty: 0,
          is_triggered: 0,
          tempo: 100,
          tempo_enabled: 1,
          time_signature_numerator: 4,
          time_signature_denominator: 4,
          time_signature_enabled: 1,
        }),
      );

      // sceneId should take priority over sceneIndex
      const result = readOneScene({ id: "789", sceneIndex: 3 });

      // Should use scene with ID "789" (index 7) not sceneIndex 3
      expect(result.path).toBe("s7");
      expect(result.name).toBe("Priority Test Scene");
    });
  });
});

describe("read-scene include schema", () => {
  it("accepts 'warp' in the include enum (parity with read-clip)", () => {
    // warp clip detail must be requestable explicitly through the tool, not
    // only via "*" — the handler already forwards it correctly to readClip.
    // "include" is a declared schema key, so it is always present.
    const includeSchema = toolDefReadScene.toolOptions.inputSchema
      .include as ZodType;

    expect(() => includeSchema.parse(["clips", "warp"])).not.toThrow();
    expect(includeSchema.parse(["warp"])).toStrictEqual(["warp"]);
  });
});
