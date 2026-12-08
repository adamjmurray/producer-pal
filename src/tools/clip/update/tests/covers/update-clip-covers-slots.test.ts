// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// Two clips of one call sent to the same clip slot: the earlier clip's move is
// pointless, so it is left unwritten and says so.

import { describe, expect, it } from "vitest";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import { registerMockObject } from "#src/test/mocks/mock-registry.ts";
import {
  setupMidiClipMock,
  setupUpdateClipMocks,
} from "#src/tools/clip/update/helpers/update-clip-test-helpers.ts";
import { type ClipResult } from "#src/tools/clip/helpers/clip-results.ts";
import { updateClip } from "#src/tools/clip/update/update-clip.ts";
import { FIRST, SECOND, setUpTwoClips } from "./covers-test-helpers.ts";

describe("updateClip - a clip a later move into the same slot overwrites", () => {
  it("leaves a session clip unwritten when a later session clip goes to its slot", async () => {
    const mocks = setupUpdateClipMocks();

    setupMidiClipMock(mocks.clip123);
    setupMidiClipMock(mocks.clip456);
    registerMockObject("midi-track", {
      path: livePath.track(5),
      type: "Track",
      properties: { has_midi_input: 1, is_frozen: 0 },
    });

    const result = (await updateClip({
      id: "123,456",
      toPath: "t5/s0,t5/s0",
    })) as ClipResult[];

    expect(result[0]).toStrictEqual({
      id: "123",
      detail: "overwritten later in this call by t5/s0",
    });
    expect(result[1]).toStrictEqual(expect.objectContaining({ path: "t5/s0" }));
    expect(result[1]).not.toHaveProperty("ok");
  });

  it("gives each sample-less audio clip its own refusal when two arrangement clips go to a slot", async () => {
    setUpTwoClips(
      [16, 16],
      false,
      { is_midi_clip: 0, is_audio_clip: 1 },
      { has_midi_input: 0 },
    );
    registerMockObject("audio-track", {
      path: livePath.track(1),
      type: "Track",
      properties: { has_midi_input: 0, is_frozen: 0 },
    });

    const refusal =
      "not moved: it's an audio clip with no sample file; drag it in Live's UI";

    expect(
      await updateClip({ id: `${FIRST},${SECOND}`, toPath: "t1/s0,t1/s0" }),
    ).toStrictEqual([
      { id: FIRST, ok: false, detail: refusal },
      { id: SECOND, ok: false, detail: refusal },
    ]);
  });
});
