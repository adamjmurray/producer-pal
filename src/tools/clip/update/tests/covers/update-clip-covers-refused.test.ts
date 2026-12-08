// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// A move that is turned down writes nothing, so it goes over nothing: it can't
// be the reason an earlier clip of the call was left unwritten.

import { beforeEach, describe, expect, it } from "vitest";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import { registerMockObject } from "#src/test/mocks/mock-registry.ts";
import { type ClipResult } from "#src/tools/clip/helpers/clip-results.ts";
import {
  setupMidiClipMock,
  setupUpdateClipMocks,
} from "#src/tools/clip/update/helpers/update-clip-test-helpers.ts";
import { updateClip } from "#src/tools/clip/update/update-clip.ts";
import {
  FIRST,
  registerClip,
  SECOND,
  setUpTwoClips,
} from "./covers-test-helpers.ts";

describe("updateClip - moves that are turned down cover nothing", () => {
  beforeEach(() => {
    registerMockObject("live-set", {
      path: livePath.liveSet,
      type: "Song",
      properties: { signature_numerator: 4, signature_denominator: 4 },
    });
    registerClip("100", 0, 0, 16);
    registerClip("101", 1, 100, 16);
    registerMockObject("track-0", {
      path: livePath.track(0),
      type: "Track",
      properties: { track_index: 0, has_midi_input: 1 },
    });
  });

  it("gives each MIDI clip its own refusal when both go to an audio track", async () => {
    registerMockObject("track-1", {
      path: livePath.track(1),
      type: "Track",
      properties: { track_index: 1, has_midi_input: 0, is_frozen: 0 },
    });

    const refusal =
      "not moved: track t1 (id track-1) is audio; a MIDI clip needs a MIDI track";

    expect(
      await updateClip({ id: "100,101", toPath: "t1[2|1],t1[2|1]" }),
    ).toStrictEqual([
      { id: "100", ok: false, detail: refusal },
      { id: "101", ok: false, detail: refusal },
    ]);
  });
});

describe("updateClip - what a clip's kind lets it cover", () => {
  it("lets an audio clip moved onto an audio track overwrite an earlier move there", async () => {
    setUpTwoClips(
      [16, 16],
      false,
      { is_midi_clip: 0, is_audio_clip: 1 },
      {
        has_midi_input: 0,
      },
    );

    const result = (await updateClip({
      id: `${FIRST},${SECOND}`,
      toPath: "t0[17|1],t0[17|1]",
    })) as ClipResult[];

    expect(result[0]).toStrictEqual({
      id: FIRST,
      detail: "overwritten later in this call by t0[17|1]",
    });
  });

  it("gives a sample-less audio clip its own refusal when two go to a take lane", async () => {
    setUpTwoClips(
      [16, 16],
      false,
      { is_midi_clip: 0, is_audio_clip: 1 },
      {
        has_midi_input: 0,
      },
    );

    expect(
      await updateClip({
        id: `${FIRST},${SECOND}`,
        toPath: "t0/l1[17|1],t0/l1[17|1]",
      }),
    ).toStrictEqual([
      {
        id: FIRST,
        ok: false,
        detail:
          "not moved: it's an audio clip with no sample file; drag it in Live's UI",
      },
      {
        id: SECOND,
        ok: false,
        detail:
          "not moved: it's an audio clip with no sample file; drag it in Live's UI",
      },
    ]);
  });
});

describe("updateClip - session clips sent where they can't go", () => {
  it("gives each MIDI clip its own refusal when both go to a slot on an audio track", async () => {
    const mocks = setupUpdateClipMocks();

    setupMidiClipMock(mocks.clip123);
    setupMidiClipMock(mocks.clip456);
    registerMockObject("audio-track", {
      path: livePath.track(5),
      type: "Track",
      properties: { has_midi_input: 0, is_frozen: 0 },
    });

    const result = (await updateClip({
      id: "123,456",
      toPath: "t5/s0,t5/s0",
    })) as ClipResult[];

    expect(result).toStrictEqual([
      {
        id: "123",
        ok: false,
        detail:
          "not moved: track t5 (id audio-track) is audio; a MIDI clip needs a MIDI track",
      },
      {
        id: "456",
        ok: false,
        detail:
          "not moved: track t5 (id audio-track) is audio; a MIDI clip needs a MIDI track",
      },
    ]);
  });
});
