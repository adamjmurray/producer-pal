// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { beforeEach, describe, expect, it } from "vitest";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import {
  installAnalyzers,
  type AnalyzerAnswers,
} from "#src/tools/device/tests/helpers/keep-last-analyzer-fixtures.ts";
import {
  registerWrapperDevice,
  type WrapperMessage,
} from "#src/tools/device/tests/helpers/plugin-host-wrapper-fixtures.ts";
import { children } from "#src/test/mocks/mock-live-api.ts";
import { registerMockObject } from "#src/test/mocks/mock-registry.ts";
import { updateTrack } from "../../update-track.ts";
import "#src/live-api-adapter/live-api-extensions.ts";

type TrackPath = ReturnType<typeof livePath.track>;

/** Register a track with a mixer, and the given devices on it. */
function registerTrack(
  id: string,
  path: TrackPath,
  devices: Array<{ id: string; native?: boolean; path?: string }> = [],
  properties: Record<string, unknown> = {},
): void {
  registerMockObject(id, {
    path,
    properties: {
      devices: children(...devices.map((d) => d.id)),
      ...properties,
    },
  });
  registerMockObject(`${id}-mixer`, { path: path.mixerDevice() });
  registerMockObject(`${id}-volume`, { path: `${path.mixerDevice()} volume` });
  registerMockObject(`${id}-panning`, {
    path: `${path.mixerDevice()} panning`,
  });

  for (const [index, device] of devices.entries()) {
    const devicePath = device.path ?? String(path.device(index));

    if (device.native === true) {
      registerMockObject(device.id, {
        path: devicePath,
        properties: { type: 2 },
      });
    } else {
      registerWrapperDevice({ id: device.id, path: devicePath });
    }
  }
}

const BEFORE_MIXER = (where: string, what: string): string =>
  `the PPal Analyzer at ${where} comes before the track's ${what}, so this change won't show in its readings`;

describe("updateTrack - an analyzer before the fader, pan and mute", () => {
  let heard: WrapperMessage[];

  /** Install the bus; the analyzer answers, and so does any id given. */
  function analyzers(answers?: AnalyzerAnswers): void {
    heard = installAnalyzers(answers ?? { "l-1": true });
  }

  beforeEach(() => {
    registerTrack("t-1", livePath.track(0), [
      { id: "eq", native: true },
      { id: "l-1" },
    ]);
    analyzers();
  });

  it("says so for gainDb, at the analyzer's real path", () => {
    expect(updateTrack({ id: "t-1", gainDb: -3 })).toStrictEqual({
      id: "t-1",
      path: "t0",
      detail: BEFORE_MIXER("t0/d1", "gainDb"),
    });
  });

  it("says so for pan", () => {
    expect(updateTrack({ id: "t-1", pan: 0.5 })).toStrictEqual({
      id: "t-1",
      path: "t0",
      detail: BEFORE_MIXER("t0/d1", "pan"),
    });
  });

  it("says so for mute, including unmuting", () => {
    expect(updateTrack({ id: "t-1", mute: true })).toStrictEqual({
      id: "t-1",
      path: "t0",
      detail: BEFORE_MIXER("t0/d1", "mute"),
    });
    expect(updateTrack({ id: "t-1", mute: false })).toStrictEqual({
      id: "t-1",
      path: "t0",
      detail: BEFORE_MIXER("t0/d1", "mute"),
    });
  });

  it("says so for leftPan and rightPan in split panning", () => {
    registerMockObject("t-1-mixer", {
      path: livePath.track(0).mixerDevice(),
      properties: { panning_mode: 1 },
    });

    // The mock doesn't keep written values, so the entry also reads one back.
    for (const param of ["leftPan", "rightPan"] as const) {
      const result = updateTrack({ id: "t-1", [param]: -0.5 }) as {
        detail: string;
      };

      expect(result.detail).toContain(BEFORE_MIXER("t0/d1", param));
    }

    const both = updateTrack({
      id: "t-1",
      rightPan: 1,
      leftPan: -1,
      gainDb: -3,
      mute: true,
    }) as { detail: string };

    expect(both.detail).toContain(
      BEFORE_MIXER("t0/d1", "gainDb, leftPan, rightPan and mute"),
    );
  });

  it("says nothing for leftPan and rightPan in stereo mode, where they do nothing", () => {
    const result = updateTrack({ id: "t-1", leftPan: -1, gainDb: -3 }) as {
      detail: string;
    };

    expect(result.detail).toContain("leftPan/rightPan had no effect");
    expect(result.detail).toContain(BEFORE_MIXER("t0/d1", "gainDb"));
  });

  it("names only the params the call wrote, in a fixed order", () => {
    expect(updateTrack({ id: "t-1", mute: true, gainDb: -3 })).toStrictEqual({
      id: "t-1",
      path: "t0",
      detail: BEFORE_MIXER("t0/d1", "gainDb and mute"),
    });
    expect(
      updateTrack({ id: "t-1", mute: true, pan: 0.5, gainDb: -3 }),
    ).toStrictEqual({
      id: "t-1",
      path: "t0",
      detail: BEFORE_MIXER("t0/d1", "gainDb, pan and mute"),
    });
  });

  it("still writes the value", () => {
    const volume = registerMockObject("volume-1", {
      path: `${livePath.track(0).mixerDevice()} volume`,
    });

    updateTrack({ id: "t-1", gainDb: -3 });

    expect(volume.set).toHaveBeenCalledWith("display_value", -3);
  });

  it("matches an analyzer Keep Last doesn't hold, and a renamed one", () => {
    registerTrack("t-2", livePath.track(1), [{ id: "l-2" }]);
    registerMockObject("l-2", {
      path: String(livePath.track(1).device(0)),
      properties: { name: "My Meter", class_name: "MxDeviceAudioEffect" },
    });
    analyzers({ "l-2": false });

    expect(updateTrack({ id: "t-2", gainDb: -3 })).toStrictEqual({
      id: "t-2",
      path: "t1",
      detail: BEFORE_MIXER("t1/d0", "gainDb"),
    });
  });

  it("names the first analyzer when there are several", () => {
    registerTrack("t-2", livePath.track(1), [{ id: "l-a" }, { id: "l-b" }]);
    analyzers({ "l-a": true, "l-b": true });

    expect(updateTrack({ id: "t-2", pan: 1 })).toStrictEqual({
      id: "t-2",
      path: "t1",
      detail: BEFORE_MIXER("t1/d0", "pan"),
    });
  });

  it("says nothing for a Max audio effect that isn't an analyzer", () => {
    registerTrack("t-2", livePath.track(1), [{ id: "max-fx" }]);
    analyzers({});

    expect(updateTrack({ id: "t-2", gainDb: -3 })).toStrictEqual({
      id: "t-2",
      path: "t1",
    });
  });

  it("says nothing, and asks nothing, on a track with no analyzer", () => {
    registerTrack("t-2", livePath.track(1), [{ id: "plain", native: true }]);
    heard.length = 0;

    expect(
      updateTrack({ id: "t-2", gainDb: -3, pan: 1, mute: true }),
    ).toStrictEqual({ id: "t-2", path: "t1" });
    expect(heard).toStrictEqual([]);
  });

  it("asks nothing when the call writes none of the three", () => {
    heard.length = 0;

    expect(updateTrack({ id: "t-1", name: "Bass", solo: true })).toStrictEqual({
      id: "t-1",
      path: "t0",
    });
    expect(heard).toStrictEqual([]);
  });

  it("says nothing for a param that did nothing here", () => {
    // Split panning ignores pan, so the analyzer has nothing to miss.
    registerMockObject("t-1-mixer", {
      path: livePath.track(0).mixerDevice(),
      properties: { panning_mode: 1 },
    });

    const result = updateTrack({ id: "t-1", pan: 0.5, gainDb: -3 }) as {
      detail: string;
    };

    expect(result.detail).toContain(BEFORE_MIXER("t0/d1", "gainDb"));
    expect(result.detail).toContain("pan had no effect");
    expect(result.detail).not.toContain("gainDb and pan");
  });

  it("joins an existing detail on the entry", () => {
    const result = updateTrack({ id: "t-1", color: "#800080", gainDb: -3 }) as {
      detail: string;
    };

    expect(result.detail).toMatch(
      /^.*; the PPal Analyzer at t0\/d1 comes before the track's gainDb/,
    );
  });

  it("falls back when the analyzer has no path to name", () => {
    registerTrack("t-2", livePath.track(1), [{ id: "l-3", path: "" }]);
    analyzers({ "l-3": true });

    expect(updateTrack({ id: "t-2", gainDb: -3 })).toStrictEqual({
      id: "t-2",
      path: "t1",
      detail: expect.stringMatching(
        /^the PPal Analyzer on this track comes before the track's gainDb, /,
      ),
    });
  });
});

describe("updateTrack - analyzer note on return and main tracks", () => {
  beforeEach(() => {
    registerTrack("r-1", livePath.returnTrack(0), [{ id: "l-r" }]);
    registerTrack("m-1", livePath.masterTrack(), [{ id: "l-m" }]);
    installAnalyzers({ "l-r": true, "l-m": true });
  });

  it("says so for a return track", () => {
    expect(updateTrack({ path: "rt0", gainDb: -3 })).toStrictEqual({
      id: "r-1",
      path: "rt0",
      detail: BEFORE_MIXER("rt0/d0", "gainDb"),
    });
  });

  it("says so for the main track", () => {
    expect(updateTrack({ path: "mt", gainDb: -3 })).toStrictEqual({
      id: "m-1",
      path: "mt",
      detail: BEFORE_MIXER("mt/d0", "gainDb"),
    });
  });

  it("doesn't count a mute the main track can't take", () => {
    const result = updateTrack({ path: "mt", pan: 0.5, mute: false }) as {
      detail: string;
    };

    expect(result.detail).toContain(BEFORE_MIXER("mt/d0", "pan"));
  });
});

describe("updateTrack - analyzer note per track in a list", () => {
  it("gives a detail only to the track that has an analyzer", () => {
    registerTrack("t-1", livePath.track(0), [{ id: "l-1" }]);
    registerTrack("t-2", livePath.track(1), [{ id: "plain", native: true }]);
    registerTrack("t-3", livePath.track(2), [{ id: "x" }, { id: "l-3" }]);
    installAnalyzers({ "l-1": true, "l-3": false });

    expect(updateTrack({ path: "t0,t1,t2", gainDb: -3 })).toStrictEqual([
      { id: "t-1", path: "t0", detail: BEFORE_MIXER("t0/d0", "gainDb") },
      { id: "t-2", path: "t1" },
      { id: "t-3", path: "t2", detail: BEFORE_MIXER("t2/d1", "gainDb") },
    ]);
  });
});
