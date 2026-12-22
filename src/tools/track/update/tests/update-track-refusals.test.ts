// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { beforeEach, describe, expect, it } from "vitest";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import {
  type RegisteredMockObject,
  ignoresWritesTo,
  mockNonExistentObjects,
  registerMockObject,
} from "#src/test/mocks/mock-registry.ts";
import {
  registerReturnTracks,
  registerTwoTracksWithSends,
} from "./sends/send-return-fixtures.ts";
import { updateTrack } from "../update-track.ts";
import "#src/live-api-adapter/live-api-extensions.ts";
import { capturedWarnings } from "#src/shared/max/v8-warning-capture.ts";

const SPLIT_ONLY =
  "leftPan/rightPan had no effect: they only apply in split panning mode — " +
  "set panningMode to 'split', or use pan";
const STEREO_ONLY =
  "pan had no effect: it only applies in stereo panning mode — set " +
  "panningMode to 'stereo', or use leftPan/rightPan";
const GAIN_DISABLED = "gainDb is disabled and was not changed";
const NO_MAIN_SWITCH = "the main track has no mute or solo";
const RETURN_CANT_ARM = "a return track can't be armed";
const NOT_ARMABLE = `arm had no effect: ${RETURN_CANT_ARM}`;
const MAIN_NOT_ARMABLE = "arm had no effect: the main track can't be armed";
const AUDIO_NOT_ARMED =
  "arm had no effect: the track stayed unarmed, probably because no audio " +
  "input device is selected in Live's audio settings";

// A write the track can't take is refused on its entry: ok:false when it was
// all the call asked of that track, a throw when that track was the only one,
// and a detail beside whatever else landed.
describe("updateTrack - refused mixer writes", () => {
  let panningParam: RegisteredMockObject;
  let volumeParam: RegisteredMockObject;

  beforeEach(() => {
    registerMockObject("123", { path: livePath.track(0) });
    registerMockObject("456", { path: livePath.track(1) });
    registerMockObject("mixer_1", { path: livePath.track(0).mixerDevice() });
    registerMockObject("mixer_2", { path: livePath.track(1).mixerDevice() });
    volumeParam = registerMockObject("volume_param_1", {
      path: `${livePath.track(0).mixerDevice()} volume`,
    });
    panningParam = registerMockObject("panning_param_1", {
      path: `${livePath.track(0).mixerDevice()} panning`,
    });
    registerMockObject("panning_param_2", {
      path: `${livePath.track(1).mixerDevice()} panning`,
    });
  });

  it("throws for a lone pan on a split-mode track", () => {
    splitMode();

    expect(() => updateTrack({ id: "123", pan: 0.5 })).toThrow(STEREO_ONLY);
    expect(panningParam.set).not.toHaveBeenCalled();
    expect(capturedWarnings()).toStrictEqual([]);
  });

  it("throws for a lone leftPan/rightPan on a stereo-mode track", () => {
    expect(() => updateTrack({ id: "123", leftPan: -1, rightPan: 1 })).toThrow(
      SPLIT_ONLY,
    );
  });

  it("throws for a lone gain Live has disabled", () => {
    volumeParam = disableVolume();

    expect(() => updateTrack({ id: "123", gainDb: -6 })).toThrow(GAIN_DISABLED);
    expect(volumeParam.set).not.toHaveBeenCalled();
  });

  it("keeps the hit and says why pan didn't land beside a gain that did", () => {
    splitMode();

    expect(updateTrack({ id: "123", gainDb: -6, pan: 0.5 })).toStrictEqual({
      id: "123",
      path: "t0",
      panningMode: "split",
      detail: STEREO_ONLY,
    });
    expect(volumeParam.set).toHaveBeenCalledWith("display_value", -6);
  });

  it("counts a panningMode that landed as work beside refused split pans", () => {
    expect(
      updateTrack({ id: "123", panningMode: "stereo", leftPan: -1 }),
    ).toStrictEqual({ id: "123", path: "t0", detail: SPLIT_ONLY });
  });

  it("keeps the hit beside a disabled gain when a pan landed", () => {
    disableVolume();

    expect(updateTrack({ id: "123", gainDb: -6, pan: 0.5 })).toStrictEqual({
      id: "123",
      path: "t0",
      detail: expect.stringContaining(GAIN_DISABLED),
    });
    expect(panningParam.set).toHaveBeenCalledWith("value", 0.5);
  });

  it("keeps a refused track's slot in a multi-track call", () => {
    splitMode();

    expect(updateTrack({ id: "123,456", pan: 0.5 })).toStrictEqual([
      { id: "123", ok: false, detail: STEREO_ONLY },
      { id: "456", path: "t1" },
    ]);
  });
});

describe("updateTrack - refused mute, solo and arm", () => {
  let mainTrack: RegisteredMockObject;
  let returnTrack: RegisteredMockObject;

  beforeEach(() => {
    registerMockObject("123", { path: livePath.track(0) });
    mainTrack = registerMockObject("main", {
      path: livePath.masterTrack(),
      properties: { can_be_armed: 0 },
    });
    returnTrack = registerMockObject("ret1", {
      path: livePath.returnTrack(0),
      properties: { can_be_armed: 0 },
    });
  });

  it.each([
    ["mute", { mute: true }],
    ["solo", { solo: true }],
  ])("throws for a lone %s on the main track", (switchName, params) => {
    expect(() => updateTrack({ id: "main", ...params })).toThrow(
      `${switchName} had no effect: ${NO_MAIN_SWITCH}`,
    );
    expect(mainTrack.set).not.toHaveBeenCalledWith(
      switchName,
      expect.anything(),
    );
    expect(capturedWarnings()).toStrictEqual([]);
  });

  it("keeps the hit and says why mute didn't land beside a color that did", () => {
    const result = updateTrack({ id: "main", color: "#FF3636", mute: true });

    expect(result).toStrictEqual({
      id: "main",
      path: "mt",
      detail: `mute had no effect: ${NO_MAIN_SWITCH}`,
    });
    expect(mainTrack.set).toHaveBeenCalledWith("color", 16725558);
    expect(mainTrack.set).not.toHaveBeenCalledWith("mute", expect.anything());
  });

  it("keeps the hit beside a name that landed on the main track", () => {
    const result = updateTrack({ id: "main", name: "Master", mute: true });

    expect(result).toStrictEqual({
      id: "main",
      path: "mt",
      detail: `mute had no effect: ${NO_MAIN_SWITCH}`,
    });
    expect(mainTrack.set).toHaveBeenCalledWith("name", "Master");
  });

  it("names both switches once when mute and solo are refused together", () => {
    expect(() => updateTrack({ id: "main", mute: true, solo: true })).toThrow(
      `mute and solo had no effect: ${NO_MAIN_SWITCH}`,
    );
  });

  // Off is already the state the call asked for, so it is a no-op, not a
  // refusal: a detail, no ok, and never a throw.
  it("says mute and solo are already off on the main track", () => {
    expect(updateTrack({ id: "main", mute: false, solo: false })).toStrictEqual(
      {
        id: "main",
        path: "mt",
        detail: `mute and solo already off: ${NO_MAIN_SWITCH}`,
      },
    );
    expect(mainTrack.set).not.toHaveBeenCalledWith("mute", expect.anything());
    expect(mainTrack.set).not.toHaveBeenCalledWith("solo", expect.anything());
  });

  it("says arm is already off on a track that can't be armed", () => {
    expect(updateTrack({ id: "ret1", arm: false })).toStrictEqual({
      id: "ret1",
      path: "rt0",
      detail: `arm already off: ${RETURN_CANT_ARM}`,
    });
    expect(returnTrack.set).not.toHaveBeenCalledWith("arm", expect.anything());
  });

  it("keeps an off arm's entry a hit in a multi-track call", () => {
    expect(updateTrack({ id: "123,ret1", arm: false })).toStrictEqual([
      { id: "123", path: "t0" },
      {
        id: "ret1",
        path: "rt0",
        detail: `arm already off: ${RETURN_CANT_ARM}`,
      },
    ]);
  });

  it("refuses mute on the main track but notes solo off as done", () => {
    expect(updateTrack({ id: "main", mute: true, solo: false })).toStrictEqual({
      id: "main",
      path: "mt",
      detail:
        `mute had no effect: ${NO_MAIN_SWITCH}; ` +
        `solo already off: ${NO_MAIN_SWITCH}`,
    });
  });

  it("sets mute and solo on a return track", () => {
    expect(updateTrack({ id: "ret1", mute: true, solo: true })).toStrictEqual({
      id: "ret1",
      path: "rt0",
    });
    expect(returnTrack.set).toHaveBeenCalledWith("mute", true);
    expect(returnTrack.set).toHaveBeenCalledWith("solo", true);
  });

  it("sets mute and solo on a group track", () => {
    const group = registerMockObject("grp1", {
      path: livePath.track(5),
      properties: { can_be_armed: 0, is_foldable: 1 },
    });

    expect(updateTrack({ id: "grp1", mute: true, solo: true })).toStrictEqual({
      id: "grp1",
      path: "t5",
    });
    expect(group.set).toHaveBeenCalledWith("mute", true);
    expect(group.set).toHaveBeenCalledWith("solo", true);
  });

  it.each([
    ["return", "ret1", NOT_ARMABLE],
    ["main", "main", MAIN_NOT_ARMABLE],
  ])("throws for a lone arm on a %s track", (_kind, id, message) => {
    expect(() => updateTrack({ id, arm: true })).toThrow(message);
  });

  it("names no kind for any other track Live can't arm", () => {
    registerMockObject("odd1", {
      path: livePath.track(6),
      properties: { can_be_armed: 0, is_foldable: 0 },
    });

    expect(() => updateTrack({ id: "odd1", arm: true })).toThrow(
      "arm had no effect: this track can't be armed",
    );
  });

  it("names the freeze on a frozen track, and the fix only when arming", () => {
    const frozen = registerMockObject("ice1", {
      path: livePath.track(6),
      properties: { can_be_armed: 0, is_foldable: 0, is_frozen: 1 },
    });

    expect(() => updateTrack({ id: "ice1", arm: true })).toThrow(
      /^arm had no effect: the track is frozen; unfreeze it first$/,
    );
    expect(updateTrack({ id: "ice1", arm: false })).toStrictEqual({
      id: "ice1",
      path: "t6",
      detail: "arm already off: the track is frozen",
    });
    expect(frozen.set).not.toHaveBeenCalledWith("arm", expect.anything());
  });

  it("throws for a lone arm on a group track", () => {
    const group = registerMockObject("grp1", {
      path: livePath.track(5),
      properties: { can_be_armed: 0, is_foldable: 1 },
    });

    expect(() => updateTrack({ id: "grp1", arm: true })).toThrow(
      "arm had no effect: a group track can't be armed",
    );
    expect(group.set).not.toHaveBeenCalledWith("arm", expect.anything());
  });

  it("keeps the hit beside a mute that landed on a non-armable track", () => {
    expect(updateTrack({ id: "ret1", mute: true, arm: true })).toStrictEqual({
      id: "ret1",
      path: "rt0",
      detail: NOT_ARMABLE,
    });
    expect(returnTrack.set).toHaveBeenCalledWith("mute", true);
    expect(returnTrack.set).not.toHaveBeenCalledWith("arm", expect.anything());
  });

  it("keeps a refused track's slot in a multi-track call", () => {
    expect(updateTrack({ id: "123,ret1,main", arm: true })).toStrictEqual([
      { id: "123", path: "t0" },
      { id: "ret1", ok: false, detail: NOT_ARMABLE },
      { id: "main", ok: false, detail: MAIN_NOT_ARMABLE },
    ]);
  });
});

// Live can say a track can be armed, then ignore the write.
describe("updateTrack - arm Live ignored", () => {
  let audioTrack: RegisteredMockObject;

  /**
   * Register an armable track whose arm never changes.
   * @param id - The track's id
   * @param path - Where it sits
   * @param properties - Its arm state and kind
   * @returns The track
   */
  function stuckTrack(
    id: string,
    path: { toString: () => string },
    properties: Record<string, unknown>,
  ): RegisteredMockObject {
    const track = registerMockObject(id, {
      path: String(path),
      properties,
    });

    ignoresWritesTo(track, "arm");

    return track;
  }

  beforeEach(() => {
    registerMockObject("ok1", {
      path: livePath.track(0),
      properties: { arm: 0 },
    });
    audioTrack = stuckTrack("aud1", livePath.track(1), {
      arm: 0,
      has_midi_input: 0,
    });
  });

  it("throws for a lone arm on an audio track, with the likely reason", () => {
    expect(() => updateTrack({ id: "aud1", arm: true })).toThrow(
      AUDIO_NOT_ARMED,
    );
    expect(audioTrack.set).toHaveBeenCalledWith("arm", true);
    expect(capturedWarnings()).toStrictEqual([]);
  });

  it.each([
    ["a MIDI track", livePath.track(2), 1],
    ["a return track", livePath.returnTrack(0), 0],
  ])("gives no reason for %s", (_kind, path, hasMidiInput) => {
    stuckTrack("odd1", path, { arm: 0, has_midi_input: hasMidiInput });

    expect(() => updateTrack({ id: "odd1", arm: true })).toThrow(
      /^arm had no effect: the track stayed unarmed$/,
    );
  });

  it("says a track asked to disarm stayed armed", () => {
    stuckTrack("aud2", livePath.track(2), { arm: 1, has_midi_input: 0 });

    expect(() => updateTrack({ id: "aud2", arm: false })).toThrow(
      /^arm had no effect: the track stayed armed$/,
    );
  });

  it("applies the rest of what the call asked", () => {
    expect(
      updateTrack({ id: "aud1", name: "Vox", mute: true, arm: true }),
    ).toStrictEqual({ id: "aud1", path: "t1", detail: AUDIO_NOT_ARMED });
    expect(audioTrack.set).toHaveBeenCalledWith("name", "Vox");
    expect(audioTrack.set).toHaveBeenCalledWith("mute", true);
  });

  it("marks only the track that stayed unarmed", () => {
    expect(updateTrack({ id: "ok1,aud1", arm: true })).toStrictEqual([
      { id: "ok1", path: "t0" },
      { id: "aud1", ok: false, detail: AUDIO_NOT_ARMED },
    ]);
  });

  it("doesn't count the arm as changed when a later write throws", () => {
    registerMockObject("aud1-mixer", {
      path: livePath.track(1).mixerDevice(),
    });
    registerMockObject("aud1-volume", {
      path: `${livePath.track(1).mixerDevice()} volume`,
    }).set.mockImplementation(() => {
      throw new Error("Live refused the write");
    });

    expect(
      updateTrack({ id: "aud1", name: "Vox", arm: true, gainDb: -6 }),
    ).toStrictEqual({
      id: "aud1",
      path: "t1",
      detail: "Live refused the write; already changed: name",
    });
  });
});

// A track whose every send failed, and that was asked for nothing else, had
// nothing land: ok:false in a list, and a lone one throws naming each send.
describe("updateTrack - every send failed", () => {
  beforeEach(() => {
    registerTwoTracksWithSends(["send_1"], ["send_2"]);
    registerMockObject("send_1", { properties: { is_enabled: 0 } });
    registerMockObject("send_2", {});
    registerReturnTracks("A-Reverb");
  });

  it("throws for a lone track, naming each send", () => {
    expect(() =>
      updateTrack({
        id: "123",
        sends: [
          { return: "A", gainDb: -6 },
          { return: "Z", gainDb: -6 },
        ],
      }),
    ).toThrow(
      `no send landed — "A-Reverb": ${GAIN_DISABLED} — a rack macro is mapped to it. Set that macro instead, or unmap it in Live.; "Z": no return track matching "Z" (Available: A-Reverb)`,
    );
  });

  it("keeps the track's slot as ok:false in a list", () => {
    expect(
      updateTrack({ id: "123,456", sends: [{ return: "A", gainDb: -6 }] }),
    ).toStrictEqual([
      {
        id: "123",
        ok: false,
        detail: expect.stringMatching(/^no send landed — "A-Reverb": gainDb/),
      },
      expect.objectContaining({ id: "456", path: "t1" }),
    ]);
  });

  it("keeps the hit and its failed send when a name landed", () => {
    expect(
      updateTrack({
        id: "123",
        name: "Bass",
        sends: [{ return: "A", gainDb: -6 }],
      }),
    ).toStrictEqual({
      id: "123",
      path: "t0",
      sends: [
        {
          return: "A-Reverb",
          returnId: "return_A",
          ok: false,
          detail: expect.stringContaining(GAIN_DISABLED),
        },
      ],
    });
  });
});

describe("updateTrack - a call refused up front", () => {
  let track123: RegisteredMockObject;
  let track456: RegisteredMockObject;

  beforeEach(() => {
    track123 = registerMockObject("123", { path: livePath.track(0) });
    track456 = registerMockObject("456", { path: livePath.track(1) });
  });

  it.each([
    { id: "123" },
    { path: "t0,t1" },
    { id: "123", sends: [] },
    { id: "123", gainDb: undefined },
  ])("refuses %j, which asks nothing of the tracks", (args) => {
    expect(() => updateTrack(args)).toThrow(
      "nothing to update: id and path only name the tracks; also send a param to change",
    );
  });

  it("refuses a path it can't parse, writing nothing", () => {
    expect(() =>
      updateTrack({ path: "t0,not-a-path,t1", name: "A,B,C" }),
    ).toThrow('invalid path "not-a-path"');
    expect(track123.set).not.toHaveBeenCalled();
    expect(track456.set).not.toHaveBeenCalled();
  });

  it("still skips only its own target for a path that parses but names nothing", () => {
    mockNonExistentObjects();

    expect(updateTrack({ path: "t0,t9", name: "A,B" })).toStrictEqual([
      { id: "123", path: "t0" },
      {
        path: "t9",
        ok: false,
        detail: 'no track at path "t9"; ppal-create-track adds tracks',
      },
    ]);
  });
});

/**
 * Put track 0's mixer in split panning mode.
 */
function splitMode(): void {
  registerMockObject("mixer_1", {
    path: livePath.track(0).mixerDevice(),
    properties: { panning_mode: 1 },
  });
}

/**
 * Make track 0's volume a parameter Live has disabled.
 * @returns The disabled volume parameter mock
 */
function disableVolume(): RegisteredMockObject {
  return registerMockObject("volume_param_1", {
    path: `${livePath.track(0).mixerDevice()} volume`,
    properties: { is_enabled: 0 },
  });
}
