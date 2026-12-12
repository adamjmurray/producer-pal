// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import {
  readBackAudioClipProperties,
  setAudioClipProperties,
} from "#src/tools/clip/helpers/audio-clip-properties.ts";
import { clipReading } from "./audio-clip-reading-test-helpers.ts";

describe("setAudioClipProperties", () => {
  it("writes nothing for values that weren't sent", () => {
    const clip = clipReading();

    setAudioClipProperties(clip, {});

    expect(clip.set).not.toHaveBeenCalled();
  });

  it("writes the pitch as whole semitones and cents", () => {
    const clip = clipReading();

    setAudioClipProperties(clip, { pitchShift: 3.25 });

    expect(clip.set).toHaveBeenCalledWith("pitch_coarse", 3);
    expect(clip.set).toHaveBeenCalledWith("pitch_fine", 25);
  });

  it("writes a warp mode it knows, and leaves one it doesn't", () => {
    const clip = clipReading();

    setAudioClipProperties(clip, { warpMode: "beats" });
    setAudioClipProperties(clip, { warpMode: "nope" as "beats" });

    expect(clip.set).toHaveBeenCalledTimes(1);
    expect(clip.set).toHaveBeenCalledWith("warp_mode", 0);
  });
});

describe("readBackAudioClipProperties", () => {
  it("says nothing for values that weren't asked for", () => {
    expect(readBackAudioClipProperties(clipReading(), {})).toStrictEqual({});
  });

  it("says nothing when the values can't be read", () => {
    expect(
      readBackAudioClipProperties(clipReading(), {
        gainDb: -6,
        pitchShift: 3.25,
        warpMode: "beats",
      }),
    ).toStrictEqual({});
  });

  // -70 dB writes a raw gain of 0, so the raw gain's own distance from it is
  // exact.
  it("takes a raw gain within a ten-thousandth of the one written as landed", () => {
    expect(
      readBackAudioClipProperties(clipReading({ gain: 1e-4 }), {
        gainDb: -70,
      }),
    ).toStrictEqual({});
    expect(
      readBackAudioClipProperties(clipReading({ gain: 2e-4 }), {
        gainDb: -70,
      }),
    ).toStrictEqual({ gainDb: expect.any(Number) });
  });

  it("says nothing of a pitch whose cents can't be read", () => {
    expect(
      readBackAudioClipProperties(clipReading({ pitch_coarse: 3 }), {
        pitchShift: 3.25,
      }),
    ).toStrictEqual({});
  });

  it("says what pitch Live kept in place of the one asked for", () => {
    expect(
      readBackAudioClipProperties(
        clipReading({ pitch_coarse: 3, pitch_fine: 50 }),
        { pitchShift: 3.25 },
      ),
    ).toStrictEqual({ pitchShift: 3.5 });
  });

  it("says nothing of a warp mode it has no name for", () => {
    expect(
      readBackAudioClipProperties(clipReading({ warp_mode: 4 }), {
        warpMode: "nope" as "beats",
      }),
    ).toStrictEqual({});
  });

  it("says what warp mode Live kept in place of the one asked for", () => {
    expect(
      readBackAudioClipProperties(clipReading({ warp_mode: 1 }), {
        warpMode: "beats",
      }),
    ).toStrictEqual({ warpMode: "tones" });
  });

  it("says nothing when the mode landed", () => {
    expect(
      readBackAudioClipProperties(clipReading({ warp_mode: 0 }), {
        warpMode: "beats",
      }),
    ).toStrictEqual({});
  });
});
