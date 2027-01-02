// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import * as maxConsole from "#src/shared/max/v8-max-console.ts";
import {
  type RegisteredMockObject,
  mockNonExistentObjects,
  registerMockObject,
} from "#src/test/mocks/mock-registry.ts";
import { resolvePath } from "#src/tools/session/helpers/select-path-resolution.ts";
import { toolDefSelect } from "#src/tools/session/select.def.ts";
import { select } from "#src/tools/session/select.ts";
import { resolveToolSchema } from "#src/tools/shared/tool-framework/resolve-tool-schema.ts";
import { unsetEmptyParams } from "#src/tools/shared/tool-framework/unset-empty-params.ts";
import {
  registerFilledSlotObjects,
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

// One param covers all three shapes select can act on. Which one a path names
// is decided by the grammar, not by which param the caller reached for.
describe("select path param", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetSelectTestState();
  });

  it("selects a clip slot", () => {
    const { clipSlot, songView } = setupClipSlotSelection();

    select({ path: "t0/s1" });

    expect(songView.set).toHaveBeenCalledWith(
      "highlighted_clip_slot",
      `id ${clipSlot.id}`,
    );
  });

  it("selects a device", () => {
    registerMockObject("device_at_path", {
      path: String(livePath.track(1)) + " devices 0",
      type: "Device",
    });
    const songView = setupSongViewMock();

    const result = select({ path: "t1/d0" });

    expect(songView.call).toHaveBeenCalledWith(
      "select_device",
      "id device_at_path",
    );
    expect(result.selectedDevice?.path).toBe("t1/d0");
  });

  // A trailing `inst` is a device, not something inside a rack, so select
  // reaches for the device rather than a rack target.
  it("selects a device named by type", () => {
    registerTrack1WithDevice(1);
    const songView = setupSongViewMock();

    const result = select({ path: "t1/inst" });

    expect(songView.call).toHaveBeenCalledWith(
      "select_device",
      "id device_at_path",
    );
    // select echoes the spelling the call reached the device by.
    expect(result.selectedDevice?.path).toBe("t1/inst");
  });

  // The refusal says what the track does hold, and is the only thing said
  // about it.
  it("refuses a device path whose type segment names nothing", () => {
    const warn = vi.spyOn(maxConsole, "emitWarning");

    mockNonExistentObjects();
    registerTrack1WithDevice(2);

    expect(() => select({ path: "t1/inst" })).toThrow(
      'no device at "t1/inst": t1 has no instrument',
    );
    expect(warn).not.toHaveBeenCalled();
  });

  it("refuses a chain path whose type segment names nothing", () => {
    mockNonExistentObjects();
    registerTrack1WithDevice(2);

    expect(() => select({ path: "t1/inst/c0" })).toThrow(
      'no chain at "t1/inst/c0": t1 has no instrument',
    );
  });

  it("selects a bare track", () => {
    registerMockObject("track_2", {
      path: livePath.track(2),
      type: "Track",
    });
    const songView = setupSongViewMock();

    select({ path: "t2" });

    expect(songView.set).toHaveBeenCalledWith("selected_track", "id track_2");
  });

  // What results said before 2.2.0, so a model pasting one back made a
  // well-founded guess: honor it, and warn to teach the spelling.
  it("honors the old unprefixed spelling, with a warning", () => {
    const warn = vi.spyOn(maxConsole, "emitWarning");
    const songView = setupSongViewMock();

    registerMockObject(livePath.track(0).clipSlot(1), {
      path: livePath.track(0).clipSlot(1),
    });

    select({ path: "0/1" });

    expect(songView.set).toHaveBeenCalledWith(
      "highlighted_clip_slot",
      expect.anything(),
    );
    expect(warn).toHaveBeenCalledWith(
      'path "0/1" is the old slot spelling; use "t0/s1"',
    );
  });

  // rt0 and mt used to fall through to the device parser, which answered a
  // select call with a message about device indices.
  it("selects a return or master track", () => {
    registerMockObject("return_0", {
      path: livePath.returnTrack(0),
      type: "Track",
    });
    registerMockObject("master", {
      path: livePath.masterTrack(),
      type: "Track",
    });
    const songView = setupSongViewMock();

    select({ path: "rt0" });
    expect(songView.set).toHaveBeenCalledWith("selected_track", "id return_0");

    select({ path: "mt" });
    expect(songView.set).toHaveBeenCalledWith("selected_track", "id master");
  });

  it("selects a scene", () => {
    registerMockObject("scene_3", { path: livePath.scene(3), type: "Scene" });
    const songView = setupSongViewMock();

    select({ path: "s3" });

    expect(songView.set).toHaveBeenCalledWith("selected_scene", "id scene_3");
  });

  // The grammar bounds no index, so "t99" parses and names a track that isn't
  // there. Refuse it in the same words whichever spelling the caller reached
  // for — a selection that quietly doesn't happen reads like one that did.
  it("refuses a track that doesn't exist, path or param", () => {
    mockNonExistentObjects();
    const songView = setupSongViewMock();

    expect(() => select({ path: "t99" })).toThrow('no track at "t99"');
    expect(() => select({ trackIndex: 99 })).toThrow('no track at "t99"');
    expect(songView.set).not.toHaveBeenCalledWith(
      "selected_track",
      expect.anything(),
    );
  });

  it("refuses a return or master track that doesn't exist", () => {
    mockNonExistentObjects();
    setupSongViewMock();

    expect(() => select({ path: "rt9" })).toThrow('no track at "rt9"');
    expect(() => select({ trackType: "return", trackIndex: 9 })).toThrow(
      'no track at "rt9"',
    );
    expect(() => select({ path: "mt" })).toThrow('no track at "mt"');
  });

  // Every other tool takes a comma-separated list, so a model sends one here.
  it("refuses a list of paths, saying select takes one target", () => {
    expect(() => select({ path: "t0,t1" })).toThrow(
      'invalid path "t0,t1" - select takes one target per call (Live holds one selection)',
    );
    expect(() => select({ path: "t0[loc:A, B],t1" })).toThrow(
      "select takes one target per call",
    );
    // Refused, though other tools drop a trailing comma as a typo.
    expect(() => select({ path: "t0," })).toThrow(
      "select takes one target per call",
    );
  });

  // The "+" roots name a place to create something, which select never does.
  it("refuses a path that names something to create", () => {
    expect(() => select({ path: "t+" })).toThrow(
      'invalid path "t+" - "t+" adds a track, which only ppal-create-track does; select names something that exists',
    );
    expect(() => select({ path: "s+" })).toThrow(
      'invalid path "s+" - "s+" adds a scene, which only ppal-create-scene does; select names something that exists',
    );
  });

  it("refuses a scene that doesn't exist, path or param", () => {
    mockNonExistentObjects();
    const songView = setupSongViewMock();

    expect(() => select({ path: "s99" })).toThrow('no scene at "s99"');
    expect(() => select({ sceneIndex: 99 })).toThrow('no scene at "s99"');
    expect(songView.set).not.toHaveBeenCalledWith(
      "selected_scene",
      expect.anything(),
    );
  });

  // A clip slot names two things, so say which one is missing.
  it("refuses a clip slot, naming the missing half", () => {
    mockNonExistentObjects();
    registerMockObject("track_0", { path: livePath.track(0), type: "Track" });
    registerMockObject("scene_0", { path: livePath.scene(0), type: "Scene" });
    setupSongViewMock();
    setupAppViewMock();

    expect(() => select({ path: "t9/s0" })).toThrow('no track at "t9"');
    expect(() => select({ path: "t0/s99" })).toThrow('no scene at "s99"');
    expect(() => select({ slot: "9/0" })).toThrow('no track at "t9"');

    // Live keeps a clip slot per scene on every track, so a track and scene
    // that both exist should have one — but say so rather than no-op if not.
    expect(() => select({ path: "t0/s0" })).toThrow('no clip slot at "t0/s0"');
  });

  it("refuses a device that isn't there, path or param", () => {
    mockNonExistentObjects();
    setupSongViewMock();

    expect(() => select({ path: "t0/d9" })).toThrow('no device at "t0/d9"');
    expect(() => select({ devicePath: "t0/d9" })).toThrow(
      'no device at "t0/d9"',
    );
  });

  // Nothing is touched until every target checks out, so the view a scene
  // selection would have switched to stays where it was.
  it("leaves the view alone when the target isn't there", () => {
    mockNonExistentObjects();
    setupSongViewMock();

    const appView = setupAppViewMock();

    expect(() => select({ view: "session", path: "s99" })).toThrow(
      'no scene at "s99"',
    );
    expect(appView.call).not.toHaveBeenCalledWith(
      "show_view",
      expect.anything(),
    );
  });

  // Even a path and an index that agree are refused: a path names its target on
  // its own, so an index beside it is a second spelling that can only be wrong.
  it.each([
    ["t2", { trackIndex: 2 }, "trackIndex"],
    ["s3", { sceneIndex: 3 }, "sceneIndex"],
    ["t0/s3", { trackIndex: 0, sceneIndex: 3 }, "trackIndex or sceneIndex"],
    ["t2", { trackIndex: 3 }, "trackIndex"],
    ["s3", { sceneIndex: 4 }, "sceneIndex"],
    ["t0/d1", { trackIndex: 5 }, "trackIndex"],
    ["rt0", { trackIndex: 0 }, "trackIndex"],
    ["mt/d0", { trackIndex: 5 }, "trackIndex"],
  ])("refuses path %j sent with %j", (path, indices, named) => {
    expect(() => select({ path, ...indices })).toThrow(
      `path names the target on its own - don't send ${named} with it`,
    );
  });

  // A caller that sends every param, filling the ones it has no value for with
  // null, must not be read as having named a second, conflicting target. This
  // goes through the schema the tool registers, not straight to the handler.
  it("ignores a null trackIndex/sceneIndex beside a path", () => {
    registerMockObject("track_5", { path: livePath.track(5), type: "Track" });

    const songView = setupSongViewMock();
    const params = resolveToolSchema(
      toolDefSelect.toolOptions.inputSchema,
      {},
    ).validating;
    const raw = { path: "t5", trackIndex: null, sceneIndex: null };

    select(z.object(params).parse(unsetEmptyParams(raw, params)));

    expect(songView.set).toHaveBeenCalledWith("selected_track", "id track_5");
  });

  // A blank is refused where the null is dropped: a number has no empty value,
  // so a caller sending one meant something and the call can't guess what.
  it("refuses a blank trackIndex beside a path", () => {
    const params = resolveToolSchema(
      toolDefSelect.toolOptions.inputSchema,
      {},
    ).validating;

    expect(() =>
      unsetEmptyParams({ path: "t5", trackIndex: "", sceneIndex: "" }, params),
    ).toThrow("trackIndex: a blank string is not a value for this param.");
  });

  it("refuses a path that disagrees with trackType", () => {
    expect(() => select({ path: "rt0", trackType: "master" })).toThrow(
      "path and trackType name different targets",
    );
    expect(() => select({ path: "rt0", trackType: "regular" })).toThrow(
      "path and trackType name different targets",
    );
  });

  // A slot or device path names a track without selecting it — Live moves there
  // with the slot or device. Honoring a conflicting trackType anyway would
  // select one track and highlight something on another.
  it("refuses a slot or device path that disagrees with trackType", () => {
    expect(() => select({ path: "t0/s3", trackType: "return" })).toThrow(
      "path and trackType name different targets",
    );
    expect(() => select({ path: "rt0/d1", trackType: "master" })).toThrow(
      "path and trackType name different targets",
    );
  });

  it("accepts a device path that agrees with trackType", () => {
    registerMockObject("device_at_path", {
      path: String(livePath.returnTrack(0)) + " devices 1",
      type: "Device",
    });
    setupSongViewMock();
    setupAppViewMock();

    expect(() => select({ path: "rt0/d1", trackType: "return" })).not.toThrow();
  });

  // Regression: `id` was never checked against `path` at all. Both are written
  // to Live, the last one wins, and the response named the id — so the call
  // selected the path's target and reported the id's.
  it.each([
    ["a track", "track_5", "t0/s3"],
    ["a track", "track_5", "t0/d1"],
    ["a scene", "scene_7", "t0/s3"],
    ["a clip", "clip_elsewhere", "t0/s3"],
  ])("refuses an id naming %s the path doesn't", (_what, id, path) => {
    registerIdConflictObjects();

    expect(() => select({ id, path })).toThrow(
      "path and id name different targets",
    );
  });

  // A device id was left out of the cross-check, and the two are written
  // separately: select_device put the focus on the id's device, then the slot
  // write moved the selection to the path's track. The response named both.
  it.each([
    ["another track", "device_t5", "t0/s3"],
    ["another track", "device_t5", "t0"],
    ["a return track", "device_rt0", "t0/s3"],
    ["the master track", "device_mt", "t0/s3"],
    ["a regular track", "device_t0", "mt"],
    ["a regular track", "device_t0", "rt0"],
    ["another return track", "device_rt0", "rt1"],
  ])("refuses a device id on %s than the path's", (_what, id, path) => {
    registerIdConflictObjects();

    expect(() => select({ id, path })).toThrow(
      "path and id name different targets",
    );
  });

  it.each([
    ["a slot path on its track", "device_t0", "t0/s3"],
    ["its own track", "device_t0", "t0"],
    ["its own return track", "device_rt0", "rt0"],
    ["its own master track", "device_mt", "mt"],
  ])("accepts a device id named alongside %s", (_what, id, path) => {
    registerIdConflictObjects();
    setupSongViewMock();
    setupAppViewMock();

    expect(() => select({ id, path })).not.toThrow();
  });

  it("accepts an id naming exactly what the path names", () => {
    registerIdConflictObjects();
    setupSongViewMock();
    setupAppViewMock();

    expect(() => select({ id: "track_0", path: "t0/s3" })).not.toThrow();
    expect(() => select({ id: "scene_3", path: "t0/s3" })).not.toThrow();
    expect(() => select({ id: "clip_0_3", path: "t0/s3" })).not.toThrow();
  });

  // A take lane holds many clips at many spots. Naming one of those spots is
  // selectable — see the arrangement-position cases below — the bare lane isn't.
  it("rejects a take lane, which names no one thing to select", () => {
    expect(() => select({ path: "t0/l1" })).toThrow(
      /a take lane is not selectable; name a spot on it as "t<track>\/l<lane>\[5\|1\]"/,
    );
  });

  // z.coerce.string() renders a JSON null as "null". Counting it as a target
  // refused a call that named exactly one.
  it("selects what slot names when path is a coerced null", () => {
    const warn = vi.spyOn(maxConsole, "emitWarning");
    const { clipSlot, songView } = setupClipSlotSelection();

    select({ path: "null", slot: "0/1" });

    expect(songView.set).toHaveBeenCalledWith(
      "highlighted_clip_slot",
      `id ${clipSlot.id}`,
    );
    expect(warn).toHaveBeenCalledWith('path "null" names nothing');
  });

  it("refuses path alongside a param it replaced", () => {
    expect(() => select({ path: "t0/s1", slot: "0/1" })).toThrow(
      "path names the target on its own - don't send slot with it (slot is deprecated)",
    );
    expect(() => select({ path: "t0/d1", devicePath: "t0/d1" })).toThrow(
      "path names the target on its own - don't send devicePath with it (devicePath is deprecated)",
    );
  });

  // Without a path, slot and devicePath name different things — a clip slot
  // and a device — so select takes both.
  it("selects the clip slot and the device when slot and devicePath come together", () => {
    registerMockObject("clipslot_0_3", {
      path: livePath.track(0).clipSlot(3),
      type: "ClipSlot",
      properties: { has_clip: 0 },
    });
    registerMockObject("device_at_path", {
      path: String(livePath.track(0)) + " devices 1",
      type: "Device",
    });
    const songView = setupSongViewMock();

    setupAppViewMock();

    const result = select({ slot: "0/3", devicePath: "t0/d1" });

    expect(songView.set).toHaveBeenCalledWith(
      "highlighted_clip_slot",
      "id clipslot_0_3",
    );
    expect(result.selectedDevice?.path).toBe("t0/d1");
  });

  // The same check, on a deprecated param that named nothing. A comma is not a
  // second target, so refusing reported a conflict the caller never made.
  it("selects what path names when the param it replaced names nothing", () => {
    const warn = vi.spyOn(maxConsole, "emitWarning");
    const clipSlot = registerMockObject(livePath.track(0).clipSlot(1), {
      path: livePath.track(0).clipSlot(1),
      type: "ClipSlot",
      properties: { has_clip: 0 },
    });
    const songView = setupSongViewMock();

    setupAppViewMock();

    select({ path: "t0/s1", slot: "," });

    expect(songView.set).toHaveBeenCalledWith(
      "highlighted_clip_slot",
      `id ${clipSlot.id}`,
    );
    expect(warn).toHaveBeenCalledWith('slot "," names nothing');
  });

  // On its own it leaves select with no target, which is select's read mode.
  // That reports the selection Live actually has, so nothing claims a move that
  // didn't happen — the warning is what tells the caller why.
  it("reads the current selection when the only param sent names nothing", () => {
    const warn = vi.spyOn(maxConsole, "emitWarning");
    const songView = setupSongViewMock();

    setupAppViewMock();

    const result = select({ slot: "," });

    expect(result.selectedClip).toBeUndefined();
    expect(songView.set).not.toHaveBeenCalledWith(
      "highlighted_clip_slot",
      expect.anything(),
    );
    expect(warn).toHaveBeenCalledWith('slot "," names nothing');
  });
});

/** The tracks, scenes, and clips the id-versus-path cases pick between. */
function registerIdConflictObjects(): void {
  registerMockObject("track_0", { path: livePath.track(0), type: "Track" });
  registerMockObject("track_5", { path: livePath.track(5), type: "Track" });
  registerMockObject("scene_7", { path: livePath.scene(7), type: "Scene" });
  registerFilledSlotObjects();
  registerMockObject("clip_elsewhere", {
    path: livePath.track(2).clipSlot(1).clip(),
    type: "Clip",
  });
  registerMockObject("device_t0", {
    path: livePath.track(0).device(1),
    type: "Device",
  });
  registerMockObject("device_t5", {
    path: livePath.track(5).device(1),
    type: "Device",
  });
  registerMockObject("device_rt0", {
    path: livePath.returnTrack(0).device(1),
    type: "Device",
  });
  registerMockObject("device_mt", {
    path: livePath.masterTrack().device(1),
    type: "Device",
  });
}

/**
 * Track 1 holding one device, at `t1/d0`.
 * @param deviceType - The device's Live API `type` (1 is an instrument)
 */
function registerTrack1WithDevice(deviceType: number): void {
  registerMockObject("track-1", {
    path: livePath.track(1),
    properties: { devices: ["id", "device_at_path"] },
  });
  registerMockObject("device_at_path", {
    path: String(livePath.track(1)) + " devices 0",
    type: "Device",
    properties: { type: deviceType },
  });
}

/**
 * The empty slot at `t0/s1` and the views selecting it writes to.
 * @returns The slot and song view mocks
 */
function setupClipSlotSelection(): {
  clipSlot: RegisteredMockObject;
  songView: RegisteredMockObject;
} {
  const clipSlot = registerMockObject("clipslot_0_1", {
    path: livePath.track(0).clipSlot(1),
    type: "ClipSlot",
    properties: { has_clip: 0 },
  });
  const songView = setupSongViewMock();

  setupAppViewMock();

  return { clipSlot, songView };
}

describe("resolvePath", () => {
  it("names both deprecated params when both come with path", () => {
    expect(() =>
      resolvePath({ path: "t0/s1", slot: "0/1", devicePath: "t0/d1" }),
    ).toThrow("(slot and devicePath are deprecated)");
  });

  it("keeps a trackType that agrees with the track path", () => {
    expect(resolvePath({ path: "rt1", trackType: "return" })).toStrictEqual({
      category: "return",
      trackIndex: 1,
      sceneIndex: undefined,
    });
  });
});
