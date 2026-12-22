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
  setupAudioClipMock,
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

  it("gives each audio clip its own refusal when both go to a slot on a MIDI track", async () => {
    const mocks = setupUpdateClipMocks();

    setupAudioClipMock(mocks.clip123);
    setupAudioClipMock(mocks.clip456);
    registerMockObject("midi-track", {
      path: livePath.track(5),
      type: "Track",
      properties: { has_midi_input: 1, is_frozen: 0 },
    });

    const refusal =
      "not moved: track t5 (id midi-track) is MIDI; an audio clip needs an audio track";

    expect(
      await updateClip({ id: "123,456", toPath: "t5/s0,t5/s0" }),
    ).toStrictEqual([
      { id: "123", ok: false, detail: refusal },
      { id: "456", ok: false, detail: refusal },
    ]);
  });
});

describe("updateClip - a session clip's ignored arrangement params", () => {
  it("doesn't let it cover the spot an arrangement clip was moved to", async () => {
    const mocks = setupUpdateClipMocks();

    setUpTwoClips([16, 16]);
    setupMidiClipMock(mocks.clip123, { start_time: 0, end_time: 16 });

    expect(
      await updateClip({ id: `${FIRST},123`, arrangementStart: "17|1" }),
    ).toStrictEqual([
      { id: "copy-1", path: "t0[17|1]" },
      {
        id: "123",
        ok: false,
        detail: "arrangementStart ignored: this is a session clip",
      },
    ]);
  });
});

describe("updateClip - clips whose track can't be told", () => {
  it("gives each its own refusal when both go to one position", async () => {
    registerMockObject("live-set", {
      path: livePath.liveSet,
      type: "Song",
      properties: { signature_numerator: 4, signature_denominator: 4 },
    });

    // With no path, a clip has no track to land on, so it covers nothing.
    for (const id of ["401", "402"]) {
      registerMockObject(id, {
        type: "Clip",
        properties: {
          is_arrangement_clip: 1,
          is_midi_clip: 1,
          start_time: 0,
          end_time: 8,
          signature_numerator: 4,
          signature_denominator: 4,
        },
      });
    }

    const refusal = "not moved: could not determine its track";

    expect(
      await updateClip({ id: "401,402", arrangementStart: "5|1" }),
    ).toStrictEqual([
      { id: "401", ok: false, detail: refusal },
      { id: "402", ok: false, detail: refusal },
    ]);
  });
});
