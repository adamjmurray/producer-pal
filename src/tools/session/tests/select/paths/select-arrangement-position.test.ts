// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { beforeEach, describe, expect, it, vi } from "vitest";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import * as maxConsole from "#src/shared/max/v8-max-console.ts";
import { setupCuePointMocksRegistry } from "#src/test/helpers/cue-point-test-helpers.ts";
import { children } from "#src/test/mocks/mock-live-api-property-helpers.ts";
import {
  type RegisteredMockObject,
  mockNonExistentObjects,
  registerMockObject,
} from "#src/test/mocks/mock-registry.ts";
import {
  registerMainLaneClip,
  registerTakeLaneClip,
} from "#src/tools/shared/arrangement/tests/helpers/arrangement-lane-clips.ts";
import { select } from "#src/tools/session/select.ts";
import {
  resetSelectTestState,
  setupAppViewMock,
  setupSongViewMock,
} from "../select-test-helpers.ts";

vi.mock(
  import("#src/tools/shared/helpers/live-api-values.ts"),
  async (importOriginal) => {
    const { selectLiveApiValuesMockBody } =
      await import("../select-test-helpers.ts");

    return selectLiveApiValuesMockBody(await importOriginal());
  },
);

/** Bar 5 in 4/4, the position the arrangement cases below name. */
const BAR_5 = 16;

/** Where the song ends: 11|1 */
const SONG_LENGTH = 40;

// A spot on the timeline is a target of its own: the arrangement start marker
// goes there whether or not a clip is sitting on it.
describe("select by arrangement position", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetSelectTestState();
  });

  it("selects the clip covering the position, and shows it", () => {
    const { songView, appView, liveSet } = setupArrangementMocks(BAR_5);

    const result = select({ path: "t0[5|1]" });

    expect(liveSet.set).toHaveBeenCalledWith("start_time", BAR_5);
    expect(songView.set).toHaveBeenCalledWith("selected_track", "id track_0");
    expect(songView.set).toHaveBeenCalledWith("detail_clip", "id clip_arr");
    expect(appView.call).toHaveBeenCalledWith("show_view", "Arranger");
    expect(appView.call).toHaveBeenCalledWith("focus_view", "Detail/Clip");
    expect(result).toStrictEqual({
      view: "arrangement",
      selectedTrack: { id: "track_0", path: "t0", type: "midi" },
      selectedClip: { id: "clip_arr", path: "t0[5|1]" },
    });
  });

  // The marker is the point of the call, so an empty spot is a success, not a
  // near miss — there is nothing to warn about.
  it("moves the marker and selects the track when nothing is there", () => {
    const warn = vi.spyOn(maxConsole, "emitWarning");

    const { songView, appView, liveSet } = setupArrangementMocks(0);

    const result = select({ path: "t0[5|1]" });

    expect(liveSet.set).toHaveBeenCalledWith("start_time", BAR_5);
    expect(songView.set).toHaveBeenCalledWith("selected_track", "id track_0");
    expect(songView.set).not.toHaveBeenCalledWith(
      "detail_clip",
      expect.anything(),
    );
    expect(appView.call).toHaveBeenCalledWith("show_view", "Arranger");
    expect(result).toStrictEqual({
      view: "arrangement",
      selectedTrack: { id: "track_0", path: "t0", type: "midi" },
    });
    expect(warn).not.toHaveBeenCalled();
  });

  // An explicit view beats the clip's own, the way it does for a clip named by
  // id — and with nothing to say about it, there is no warning.
  it("keeps an explicit session view", () => {
    const warn = vi.spyOn(maxConsole, "emitWarning");

    const { songView, appView, liveSet } = setupArrangementMocks(BAR_5);

    const result = select({ path: "t0[5|1]", view: "session" });

    expect(liveSet.set).toHaveBeenCalledWith("start_time", BAR_5);
    expect(songView.set).toHaveBeenCalledWith("detail_clip", "id clip_arr");
    expect(appView.call).toHaveBeenCalledWith("show_view", "Session");
    expect(appView.call).not.toHaveBeenCalledWith("show_view", "Arranger");
    expect(result.view).toBe("session");
    expect(warn).not.toHaveBeenCalled();
  });

  // Nothing disagrees: the id names the very clip sitting on that spot.
  it("takes a clipId naming the clip the position covers", () => {
    setupTrackMock("clip_arr");
    registerMainLaneClip("clip_arr", BAR_5);
    setupSongViewMock();
    setupAppViewMock();
    setupLiveSetMock();

    expect(
      select({ path: "t0[5|1]", clipId: "id clip_arr" }).selectedClip,
    ).toStrictEqual({ id: "clip_arr", path: "t0[5|1]" });
  });

  // A comma inside the brackets is part of the name, not a second target.
  it("takes a locator whose name holds a comma", () => {
    setupTrackMock("clip_arr");
    registerMainLaneClip("clip_arr", BAR_5);
    setupSongViewMock();
    setupAppViewMock();

    const { liveSet } = setupCuePointMocksRegistry({
      cuePoints: [{ id: "cue_0", time: BAR_5, name: "Verse, part 2" }],
      liveSetProps: { signature_numerator: 4, signature_denominator: 4 },
    });

    moveStartLikeLive(liveSet);

    const result = select({ path: "t0[loc:Verse, part 2]" });

    expect(liveSet.set).toHaveBeenCalledWith("start_time", BAR_5);
    expect(result.selectedClip?.id).toBe("clip_arr");
    expect(result.detail).toBeUndefined();
  });

  it("takes a position on a take lane", () => {
    setupTrackMock();
    registerTakeLaneClip("clip_take", BAR_5);

    const songView = setupSongViewMock();
    const liveSet = setupLiveSetMock();

    const result = select({ path: "t0/l1[5|1]" });

    expect(liveSet.set).toHaveBeenCalledWith("start_time", BAR_5);
    expect(songView.set).toHaveBeenCalledWith("selected_track", "id track_0");
    expect(result.selectedClip).toStrictEqual({
      id: "clip_take",
      path: "t0/l1[5|1]",
    });
  });

  // A lane the track doesn't have holds no clip, so the empty result would
  // otherwise read as "nothing recorded there". The spot itself is still a
  // target, so the call lands and its result says what it couldn't reach.
  it("says so for a take lane that isn't there, and still moves the marker", () => {
    const warn = vi.spyOn(maxConsole, "emitWarning");

    mockNonExistentObjects();
    setupTrackMock();

    const songView = setupSongViewMock();
    const appView = setupAppViewMock();
    const liveSet = setupLiveSetMock();

    const result = select({ path: "t0/l9[5|1]" });

    expect(liveSet.set).toHaveBeenCalledWith("start_time", BAR_5);
    expect(songView.set).toHaveBeenCalledWith("selected_track", "id track_0");
    expect(appView.call).toHaveBeenCalledWith("show_view", "Arranger");
    expect(result.selectedClip).toBeUndefined();
    expect(result.detail).toBe(
      'take lane "l9" does not exist on track "t0"; ' +
        "selected the track and moved the start marker to 5|1",
    );
    // About the target, so it is the result's to say and nothing warns it.
    expect(warn).not.toHaveBeenCalled();
  });

  // Live ignores a start position past the end without a word, so only reading
  // it back shows the marker stayed.
  it("says the marker didn't move past the end of the song, and selects the track", () => {
    const warn = vi.spyOn(maxConsole, "emitWarning");
    const { songView, appView, liveSet } = setupArrangementMocks(BAR_5, {
      startTime: 8,
    });

    const result = select({ path: "t0[125|1]" });

    expect(liveSet.set).toHaveBeenCalledWith("start_time", 496);
    expect(songView.set).toHaveBeenCalledWith("selected_track", "id track_0");
    expect(appView.call).toHaveBeenCalledWith("show_view", "Arranger");
    expect(result).toStrictEqual({
      detail:
        "the start marker did not move to 125|1, past the end of the song; it is at 3|1",
      view: "arrangement",
      selectedTrack: { id: "track_0", path: "t0", type: "midi" },
    });
    expect(warn).not.toHaveBeenCalled();
  });

  it("moves the marker to the very end of the song", () => {
    const { liveSet } = setupArrangementMocks(BAR_5);

    expect(select({ path: "t0[11|1]" }).detail).toBeUndefined();
    expect(liveSet.properties.start_time).toBe(SONG_LENGTH);
  });

  it("doesn't blame the end of the song for a marker that stays put inside it", () => {
    setupArrangementMocks(BAR_5, { startTime: 8, stuck: true });

    const result = select({ path: "t0[5|1]" });

    expect(result.detail).toBe(
      "the start marker did not move to 5|1; it is at 3|1",
    );
    expect(result.selectedClip?.id).toBe("clip_arr");
  });

  it("says both for a missing take lane past the end of the song", () => {
    mockNonExistentObjects();
    setupTrackMock();
    setupSongViewMock();
    setupAppViewMock();
    setupLiveSetMock({ startTime: 8 });

    const result = select({ path: "t0/l9[125|1]" });

    expect(result.detail).toBe(
      'take lane "l9" does not exist on track "t0"; selected the track, but ' +
        "the start marker did not move to 125|1, past the end of the song; it is at 3|1",
    );
    expect(result.selectedTrack?.path).toBe("t0");
  });

  it("refuses a position with no lane, which names one spot per track", () => {
    setupLiveSetMock();

    expect(() => select({ path: "[5|1]" })).toThrow(
      /a song position with no lane names a clip on every track/,
    );
  });

  // The id and the path are written to Live separately, so honoring both would
  // select one clip and move the marker to another one's spot.
  it("refuses an id naming a clip off the spot the path names", () => {
    setupTrackMock("clip_arr");
    registerMainLaneClip("clip_arr", BAR_5);
    setupLiveSetMock();
    registerMockObject("clip_other", {
      path: livePath.track(0).clipSlot(0).clip(),
      type: "Clip",
    });

    expect(() => select({ id: "id clip_other", path: "t0[5|1]" })).toThrow(
      "path and id name different targets",
    );
  });
});

/**
 * The Live Set, whose meter reads the position and whose start marker moves.
 * @param options - Where the marker starts, and whether it can move
 * @returns The registered mock, for its `set` spy
 */
function setupLiveSetMock(options?: StartMarkerOptions): RegisteredMockObject {
  const liveSet = registerMockObject("live_set", {
    path: livePath.liveSet,
    type: "Song",
    properties: { signature_numerator: 4, signature_denominator: 4 },
  });

  return moveStartLikeLive(liveSet, options);
}

interface StartMarkerOptions {
  /** Where the marker is before the call, in beats */
  startTime?: number;
  /** Live takes no start position at all */
  stuck?: boolean;
}

/**
 * Give a Live Set a start marker that moves as in Live: no further than
 * `song_length`, and silently.
 * @param liveSet - The live_set mock
 * @param options - Where the marker starts, and whether it can move
 * @param options.startTime - Where the marker is before the call, in beats
 * @param options.stuck - Live takes no start position at all
 * @returns The same mock
 */
function moveStartLikeLive(
  liveSet: RegisteredMockObject,
  { startTime = 0, stuck = false }: StartMarkerOptions = {},
): RegisteredMockObject {
  Object.assign(liveSet.properties, {
    song_length: SONG_LENGTH,
    start_time: startTime,
  });
  liveSet.set.mockImplementation((property: string, value: unknown) => {
    if (
      property === "start_time" &&
      !stuck &&
      (value as number) <= SONG_LENGTH
    ) {
      liveSet.properties.start_time = value;
    }
  });

  return liveSet;
}

/**
 * Track 0, with the arrangement clips it answers with.
 * @param clipIds - The clips on the track, in order
 */
function setupTrackMock(...clipIds: string[]): void {
  registerMockObject("track_0", {
    path: livePath.track(0),
    type: "Track",
    properties: { arrangement_clips: children(...clipIds), has_midi_input: 1 },
  });
}

/**
 * Track 0 with one arrangement clip, and the mocks a position selection writes
 * to.
 * @param clipStart - Where the clip starts, in Ableton beats
 * @param start - How the start marker behaves
 * @returns The song view, app view, and Live Set mocks
 */
function setupArrangementMocks(
  clipStart: number,
  start?: StartMarkerOptions,
): {
  songView: RegisteredMockObject;
  appView: RegisteredMockObject;
  liveSet: RegisteredMockObject;
} {
  setupTrackMock("clip_arr");
  registerMainLaneClip("clip_arr", clipStart);

  return {
    songView: setupSongViewMock(),
    appView: setupAppViewMock(),
    liveSet: setupLiveSetMock(start),
  };
}
