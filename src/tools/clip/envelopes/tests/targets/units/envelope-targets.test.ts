// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { beforeEach, describe, expect, it } from "vitest";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import {
  mockNonExistentObjects,
  registerMockObject,
} from "#src/test/mocks/mock-registry.ts";
import { type EnvelopeTrack } from "#src/tools/clip/envelopes/envelope-track.ts";
import {
  findSameParameter,
  resolveEnvelopeLines,
  type ResolvedEnvelopeLine,
} from "#src/tools/clip/envelopes/targets/envelope-targets.ts";

const TRACK_12: EnvelopeTrack = { kind: "regular", index: 12 };

/**
 * Resolve one target, which is all the lines these tests need.
 * @param target - What the line's target says
 * @param track - The clip's track
 * @returns What the target resolved to
 */
function resolve(
  target: string,
  track: EnvelopeTrack = TRACK_12,
): ResolvedEnvelopeLine {
  return resolveEnvelopeLines(
    [{ target, notation: "1|1 0" }],
    track,
  )[0] as ResolvedEnvelopeLine;
}

/**
 * The address a target resolved to.
 * @param target - What the line's target says
 * @param track - The clip's track
 * @returns The device and parameter, or the error
 */
function addressOf(target: string, track: EnvelopeTrack = TRACK_12): unknown {
  const result = resolve(target, track);

  return "target" in result ? result.target : result;
}

/**
 * Put a parameter at a Live path.
 * @param id - Its id
 * @param path - Its Live path
 */
function parameterAt(id: string, path: string): void {
  registerMockObject(id, { type: "DeviceParameter", path });
}

describe("resolveEnvelopeLines - a parameter named by id", () => {
  beforeEach(() => {
    mockNonExistentObjects();
  });

  it.each([
    ["a device parameter", "tracks 12 devices 10 parameters 15", "d10", 15],
    [
      "a parameter inside a rack",
      "tracks 12 devices 10 chains 11 devices 13 parameters 14",
      "d10/c11/d13",
      14,
    ],
    [
      "a parameter two racks deep",
      "tracks 12 devices 10 chains 11 devices 12 chains 13 devices 14 parameters 15",
      "d10/c11/d12/c13/d14",
      15,
    ],
  ])("reaches %s", (_label, tail, device, parameter) => {
    parameterAt("500", `live_set ${tail}`);

    expect(addressOf("500")).toStrictEqual({ device, parameter });
  });

  it("can't name a parameter on a return chain", () => {
    parameterAt(
      "500",
      "live_set tracks 12 devices 10 chains 11 devices 12 return_chains 13 devices 14 parameters 15",
    );

    expect(addressOf("500")).toStrictEqual(
      expect.objectContaining({
        error:
          "id 500 is inside a rack return chain, which clip automation can't reach",
      }),
    );
  });

  it("names a track's volume, pan and sends as the remote script spells them", () => {
    parameterAt("501", "live_set tracks 12 mixer_device volume");
    parameterAt("502", "live_set tracks 12 mixer_device panning");
    parameterAt("503", "live_set tracks 12 mixer_device sends 11");

    expect(addressOf("501")).toStrictEqual({ parameter: "volume" });
    expect(addressOf("502")).toStrictEqual({ parameter: "pan" });
    expect(addressOf("503")).toStrictEqual({ parameter: "send11" });
  });

  it("names a return track's mixer the same way", () => {
    parameterAt("504", "live_set return_tracks 12 mixer_device volume");
    parameterAt("505", "live_set return_tracks 12 devices 10 parameters 11");

    const track: EnvelopeTrack = { kind: "return", index: 12 };

    expect(addressOf("504", track)).toStrictEqual({ parameter: "volume" });
    expect(addressOf("505", track)).toStrictEqual({
      device: "d10",
      parameter: 11,
    });
  });

  it("reaches a rack chain's own mixer through its device path", () => {
    parameterAt(
      "506",
      "live_set tracks 12 devices 10 chains 11 mixer_device volume",
    );
    parameterAt(
      "507",
      "live_set tracks 12 devices 10 chains 11 devices 12 chains 13 mixer_device sends 14",
    );
    parameterAt(
      "508",
      "live_set tracks 12 devices 10 chains 11 devices 12 return_chains 13 mixer_device panning",
    );

    expect(addressOf("506")).toStrictEqual({
      device: "d10/c11",
      parameter: "volume",
    });
    expect(addressOf("507")).toStrictEqual({
      device: "d10/c11/d12/c13",
      parameter: "send14",
    });
    expect(addressOf("508")).toStrictEqual({
      device: "d10/c11/d12/rc13",
      parameter: "pan",
    });
  });

  it("refuses a path it only matches part of", () => {
    parameterAt("509", "live_set tracks 12 devices 10 parameters 15 extra");
    parameterAt("510", "live_set tracks 12 mixer_device volume extra");
    parameterAt(
      "511",
      "live_set tracks 12 devices 10 chains 11 mixer_device volume extra",
    );

    for (const id of ["509", "510", "511"]) {
      expect(addressOf(id)).toStrictEqual(
        expect.objectContaining({ error: expect.any(String) as string }),
      );
    }
  });

  it("takes a target with digits and more as a mixer name, not an id", () => {
    expect(addressOf("12abc")).toStrictEqual({ parameter: "12abc" });
  });
});

describe("findSameParameter", () => {
  const line = (target: string) => ({ target, notation: "1|1 0" });

  it("does not take one parameter number on two devices for the same parameter", () => {
    const a = line("a");
    const b = line("b");

    expect(
      findSameParameter([
        { line: a, target: { device: "d0", parameter: 1 } },
        { line: b, target: { device: "d1", parameter: 1 } },
      ]),
    ).toBeUndefined();
  });

  it("finds two lines on one device's parameter, and skips the ones that failed", () => {
    const a = line("a");
    const b = line("b");

    expect(
      findSameParameter([
        { line: line("x"), error: "nope" },
        { line: a, target: { device: "d0", parameter: 1 } },
        { line: b, target: { device: "d0", parameter: 1 } },
      ]),
    ).toStrictEqual([a, b]);
  });

  it("finds a track's own parameter named twice", () => {
    const a = line("volume");
    const b = line("476");

    expect(
      findSameParameter([
        { line: a, target: { parameter: "volume" } },
        { line: b, target: { parameter: "volume" } },
      ]),
    ).toStrictEqual([a, b]);
  });
});

describe("resolveEnvelopeLines - a rack chain's mixer by path", () => {
  beforeEach(() => {
    mockNonExistentObjects();
  });

  /**
   * Put a chain and its mixer in the Set.
   * @param chain - The chain's Live path
   * @param mixer - Which mixer parameters it has, by Live name
   */
  function chainWith(chain: string, mixer: string[]): void {
    registerMockObject("chain", { type: "Chain", path: chain });

    for (const name of mixer) {
      parameterAt(`mix-${name}`, `${chain} mixer_device ${name}`);
    }
  }

  it("reaches a chain's volume, pan and sends", () => {
    chainWith(String(livePath.track(12).device(10).chain(11)), [
      "volume",
      "panning",
      "sends 12",
    ]);

    expect(addressOf("t12/d10/c11/volume")).toStrictEqual({
      device: "d10/c11",
      parameter: "volume",
    });
    expect(addressOf("t12/d10/c11/pan")).toStrictEqual({
      device: "d10/c11",
      parameter: "pan",
    });
    expect(addressOf("t12/d10/c11/send12")).toStrictEqual({
      device: "d10/c11",
      parameter: "send12",
    });
  });

  it("reaches a return track's chain", () => {
    chainWith(String(livePath.returnTrack(12).device(10).chain(11)), [
      "volume",
    ]);

    expect(
      addressOf("rt12/d10/c11/volume", { kind: "return", index: 12 }),
    ).toStrictEqual({ device: "d10/c11", parameter: "volume" });
  });

  it("takes a target that only contains a chain mixer path as a mixer name", () => {
    expect(addressOf("xt12/d10/c11/volume")).toStrictEqual({
      parameter: "xt12/d10/c11/volume",
    });
    expect(addressOf("t12/d10/c11/volumes")).toStrictEqual({
      parameter: "t12/d10/c11/volumes",
    });
    expect(addressOf("t12/d10/c11/send1x")).toStrictEqual({
      parameter: "t12/d10/c11/send1x",
    });
  });

  it("refuses a chain on another track, naming the clip's track", () => {
    chainWith(String(livePath.track(3).device(10).chain(11)), ["volume"]);

    expect(addressOf("t3/d10/c11/volume")).toStrictEqual({
      line: { target: "t3/d10/c11/volume", notation: "1|1 0" },
      error:
        "t3/d10/c11 is not on the clip's track (t12), and a clip can only automate its own track",
    });
  });

  it("says a chain has no send it was asked for", () => {
    chainWith(String(livePath.track(12).device(10).chain(11)), ["volume"]);

    expect(addressOf("t12/d10/c11/send9")).toStrictEqual({
      line: { target: "t12/d10/c11/send9", notation: "1|1 0" },
      error: "t12/d10/c11 has no send9",
    });
  });
});
