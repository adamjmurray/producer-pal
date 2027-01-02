// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { type SampleAudioDecode } from "#src/shared/max/contracts/sample-audio-contract.ts";
import { decodeFlac } from "../flac-decoding.ts";
import {
  SAMPLE_DECODE_BUFFER,
  SAMPLE_DECODE_BUFFER_NAME,
} from "../sample-decode-buffer.ts";

const SOURCE = "/takes/Loop 1.flac";
const DECODE: SampleAudioDecode = {
  decoder: "buffer~",
  tempFile: "/tmp/a.wav",
  sampleType: "int24",
};

describe("decodeFlac", () => {
  let log: unknown[][];
  /** Frames the `buffer~` holds. It starts with an older file's. */
  let frames: number;
  let broken: string | undefined;

  const message = (name: string, value: string | number): void => {
    log.push([name, value]);

    if (name === broken) {
      throw new Error(`no ${name}`);
    }

    if (name === "sizeinsamps") {
      frames = value as number;
    } else if (name === "replace" && value === SOURCE) {
      // A load that fails leaves the audio as it was.
      frames = 1000;
    }
  };

  function usePatcher(patcher: unknown): void {
    vi.stubGlobal("patcher", patcher);
  }

  beforeEach(() => {
    log = [];
    frames = 500;
    broken = undefined;
    usePatcher({
      getnamed: (name: string) =>
        name === SAMPLE_DECODE_BUFFER ? { message } : null,
    });
    vi.stubGlobal(
      "Buffer",
      vi.fn(function (this: { framecount: () => number }, name: string) {
        this.framecount = () =>
          name === SAMPLE_DECODE_BUFFER_NAME ? frames : -1;
      }),
    );
    // Any use of the Live API would add to, or take from, the undo history.
    vi.stubGlobal("LiveAPI", undefined);
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("loads the file, writes the WAV and frees the audio", () => {
    expect(decodeFlac(SOURCE, DECODE)).toBe(true);
    expect(log).toStrictEqual([
      ["sizeinsamps", 1],
      ["replace", SOURCE],
      ["samptype", "int24"],
      ["writewave", "/tmp/a.wav"],
      ["sizeinsamps", 1],
    ]);
  });

  it("writes nothing when the load fails, whatever the buffer held before", () => {
    expect(decodeFlac("/takes/gone.flac", DECODE)).toBe(false);
    expect(log).toStrictEqual([
      ["sizeinsamps", 1],
      ["replace", "/takes/gone.flac"],
      ["sizeinsamps", 1],
    ]);
  });

  it.each(["replace", "samptype", "writewave"])(
    "frees the audio when %s throws",
    (name) => {
      broken = name;

      expect(decodeFlac(SOURCE, DECODE)).toBe(false);
      expect(log.at(-1)).toStrictEqual(["sizeinsamps", 1]);
      expect(frames).toBe(1);
      expect(console.error).toHaveBeenCalledExactlyOnceWith(
        expect.stringContaining(
          `Could not decode ${SOURCE}: Error: no ${name}`,
        ),
      );
    },
  );

  it("fails when the buffer can't be emptied", () => {
    broken = "sizeinsamps";

    expect(decodeFlac(SOURCE, DECODE)).toBe(false);
    expect(log).not.toContainEqual(["replace", SOURCE]);
  });

  // It would open a dialog that blocks Max.
  it("never sends a replace without a file name", () => {
    expect(decodeFlac("", DECODE)).toBe(false);
    expect(log).toStrictEqual([]);
  });

  it.each([
    ["there is no patcher", undefined],
    ["the patch has no buffer~", { getnamed: () => null }],
  ])("decodes nothing when %s", (_what, patcher) => {
    usePatcher(patcher);

    expect(decodeFlac(SOURCE, DECODE)).toBe(false);
    expect(log).toStrictEqual([]);
  });
});
