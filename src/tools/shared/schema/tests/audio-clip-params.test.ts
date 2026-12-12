// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { audioClipParams } from "../audio-clip-params.ts";

describe("audioClipParams", () => {
  it("publishes gain, pitch shift and warp mode", () => {
    expect(Object.keys(audioClipParams())).toStrictEqual([
      "gainDb",
      "pitchShift",
      "warpMode",
    ]);
  });

  it("coerces numbers and holds them to Live's ranges", () => {
    const { gainDb, pitchShift } = audioClipParams();

    expect(gainDb!.parse("-70")).toBe(-70);
    expect(() => gainDb!.parse(25)).toThrow(/expected number to be <=24/);
    expect(pitchShift!.parse("-48")).toBe(-48);
    expect(() => pitchShift!.parse(49)).toThrow(/expected number to be <=48/);
  });

  it("accepts values across the range and refuses ones below it", () => {
    const { gainDb, pitchShift } = audioClipParams();

    expect(gainDb!.parse(0)).toBe(0);
    expect(() => gainDb!.parse(-71)).toThrow(/expected number to be >=-70/);
    expect(pitchShift!.parse(0.5)).toBe(0.5);
    expect(() => pitchShift!.parse(-49)).toThrow(/expected number to be >=-48/);
  });

  it("describes each param for the model", () => {
    const params = audioClipParams();

    expect(
      Object.fromEntries(
        Object.entries(params).map(([name, schema]) => [
          name,
          schema.description,
        ]),
      ),
    ).toStrictEqual({
      gainDb: "audio clip gain in decibels, 0 = unity (ignored for MIDI)",
      pitchShift:
        "audio clip pitch shift in semitones, supports decimals (ignored for MIDI)",
      warpMode: "audio clip warp mode (ignored for MIDI)",
    });
  });

  it("accepts only Live's warp modes", () => {
    const { warpMode } = audioClipParams();

    for (const mode of [
      "beats",
      "tones",
      "texture",
      "repitch",
      "complex",
      "pro",
    ]) {
      expect(warpMode!.parse(mode)).toBe(mode);
    }

    expect(() => warpMode!.parse("bounce")).toThrow(/Invalid option/);
  });
});
