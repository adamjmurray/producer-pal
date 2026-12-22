// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { beforeEach, describe, expect, it, vi } from "vitest";
import * as maxConsole from "#src/shared/max/v8-max-console.ts";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import { children } from "#src/test/mocks/mock-live-api-property-helpers.ts";
import {
  mockNonExistentObjects,
  registerMockObject,
} from "#src/test/mocks/mock-registry.ts";
import { toolDefReadClip } from "#src/tools/clip/read/read-clip.def.ts";
import { readClip, readOneClip } from "#src/tools/clip/read/read-clip.ts";
import { resolveToolSchema } from "#src/tools/shared/tool-framework/resolve-tool-schema.ts";
import { parseNullLocationArgs } from "#src/tools/clip/helpers/tests/null-location-params-test-helpers.ts";
import { unsetEmptyParams } from "#src/tools/shared/tool-framework/unset-empty-params.ts";
import { setupMidiClipMock } from "./read-clip-test-helpers.ts";

// A caller that sends every param, filling the ones it has no value for with
// null, must not be read as having named t0/s0. z.coerce.number() turns both a
// null and a blank into 0, so this goes through the schema the tool registers,
// not straight to the handler.
describe("readOneClip location params through the tool schema", () => {
  const params = resolveToolSchema(
    toolDefReadClip.toolOptions.inputSchema,
    {},
  ).validating;

  it("refuses a null trackIndex/sceneIndex instead of reading t0/s0", () => {
    const raw = { id: null, trackIndex: null, sceneIndex: null };
    const args = parseNullLocationArgs(params, raw);

    expect(() => readOneClip(args)).toThrow("id or path is required");
  });

  // A blank is refused where the null is dropped: a number has no empty value,
  // so a caller sending one meant something and the call can't guess what.
  it("refuses a blank trackIndex outright", () => {
    expect(() =>
      unsetEmptyParams({ trackIndex: "", sceneIndex: "" }, params),
    ).toThrow("trackIndex: a blank string is not a value for this param.");
  });
});

/**
 * Register a 4/4 Set whose track 1 holds one arrangement clip starting at 5|1.
 */
function setupArrangementClipAt5_1(): void {
  registerMockObject("live-set", {
    path: livePath.liveSet,
    properties: { signature_numerator: 4, signature_denominator: 4 },
  });
  setupMidiClipMock({
    path: livePath.track(1).arrangementClip(0),
    clipId: "arr_clip",
    clipProps: { name: "Verse", start_time: 16, is_arrangement_clip: 1 },
  });
  registerMockObject("track_1", {
    path: livePath.track(1),
    type: "Track",
    properties: { arrangement_clips: children("arr_clip") },
  });
}

describe("readOneClip path param", () => {
  it("tells a call that names no clip how to name one", () => {
    expect(() => readOneClip({})).toThrow(
      'id or path is required, e.g. path: "t0/s0"; ppal-read-track (include session-clips or arrangement-clips) lists them',
    );
  });

  it("reads the clip at a clip slot", () => {
    setupMidiClipMock({
      trackIndex: 1,
      sceneIndex: 1,
      clipProps: { name: "Test Clip" },
    });

    const result = readOneClip({ path: "t1/s1" });

    expect(result.name).toBe("Test Clip");
  });

  // A track holds one clip per scene, so a path without a scene names nothing
  // in particular.
  it("rejects a bare track path", () => {
    expect(() => readOneClip({ path: "t1" })).toThrow(
      'invalid path "t1" - a track has no one clip',
    );
  });

  // The grammar bounds no index, so "t99" parses and the existence check
  // downstream is the only thing standing between it and a wrong read.
  it("rejects a well-formed path that points at no track", () => {
    mockNonExistentObjects();

    expect(() => readOneClip({ path: "t99/s0" })).toThrow('no track at "t99"');
  });

  // A take lane holds many clips, so the lane alone still names none in
  // particular — but the lane plus a position does, and that is what a result
  // reports. The error names the session spelling because that is what a bare
  // lane most often means here.
  it("rejects a take lane path and names what to send instead", () => {
    expect(() => readOneClip({ path: "t1/l0" })).toThrow(
      'invalid path "t1/l0" - take lanes hold arrangement clips; ' +
        'name a clip slot as "t<track>/s<scene>" (e.g., "t1/s0")',
    );
  });

  // The round trip a result relies on: read-clip reports "t1[5|1]" for an
  // arrangement clip, and that same string reads it back.
  it("reads an arrangement clip by where it starts", () => {
    setupArrangementClipAt5_1();

    const result = readOneClip({ path: "t1[5|1]" });

    expect(result.name).toBe("Verse");
    expect(result.path).toBe("t1[5|1]");
  });

  // Two spellings of one clip is not a conflict; two clips is. The id check
  // below reads the id, so only the path branch can catch this.
  it("refuses an id naming a different clip than an arrangement path", () => {
    setupArrangementClipAt5_1();

    expect(() => readOneClip({ path: "t1[5|1]", id: "stale" })).toThrow(
      'id "stale" and path "t1[5|1]" name different clips',
    );
  });

  it("throws when no clip starts at the position named", () => {
    registerMockObject("live-set", {
      path: livePath.liveSet,
      properties: { signature_numerator: 4, signature_denominator: 4 },
    });
    registerMockObject("track_1", {
      path: livePath.track(1),
      type: "Track",
      properties: { arrangement_clips: children() },
    });

    expect(() => readOneClip({ path: "t1[9|1]" })).toThrow(
      'no clip at path "t1[9|1]"',
    );
  });

  // What results said before 2.2.0, so a model pasting one back made a
  // well-founded guess: honor it, and warn to teach the spelling.
  it("honors the old unprefixed spelling, with a warning", () => {
    const warn = vi.spyOn(maxConsole, "emitWarning");

    setupMidiClipMock({
      trackIndex: 1,
      sceneIndex: 1,
      clipProps: { name: "Test Clip" },
    });

    expect(readOneClip({ path: "1/1" }).name).toBe("Test Clip");
    expect(warn).toHaveBeenCalledWith(
      'path "1/1" is the old slot spelling; use "t1/s1"',
    );
  });

  it("still reads via the deprecated slot", () => {
    setupMidiClipMock({
      trackIndex: 1,
      sceneIndex: 1,
      clipProps: { name: "Test Clip" },
    });

    expect(readOneClip({ slot: "1/1" }).name).toBe("Test Clip");
  });

  // The alias read-clip already accepted undeclared, now a real hidden param.
  it("reads via the trackIndex/sceneIndex fallback", () => {
    setupMidiClipMock({
      trackIndex: 1,
      sceneIndex: 1,
      clipProps: { name: "Test Clip" },
    });

    expect(readOneClip({ trackIndex: 1, sceneIndex: 1 }).name).toBe(
      "Test Clip",
    );
  });

  // A slot that names nothing is not a second clip, so it can't shadow the
  // fallback. It used to throw on the way to parsing it.
  it("falls back to trackIndex/sceneIndex when slot names nothing", () => {
    const warn = vi.spyOn(maxConsole, "emitWarning");

    setupMidiClipMock({
      trackIndex: 1,
      sceneIndex: 1,
      clipProps: { name: "Test Clip" },
    });

    expect(readOneClip({ slot: ",", trackIndex: 1, sceneIndex: 1 }).name).toBe(
      "Test Clip",
    );
    expect(warn).toHaveBeenCalledWith('slot "," names nothing');
  });

  // Picking one and reading the other clip is the silent wrong-clip bug path
  // replaces — and the framework would then append "the value was honored"
  // about the one that wasn't.
  it("refuses path and slot together instead of picking one", () => {
    setupMidiClipMock({
      trackIndex: 1,
      sceneIndex: 1,
      clipProps: { name: "From path" },
    });
    setupMidiClipMock({
      trackIndex: 2,
      sceneIndex: 3,
      clipProps: { name: "From slot" },
    });

    expect(() => readOneClip({ path: "t1/s1", slot: "2/3" })).toThrow(
      "path names the clip on its own - don't send slot with it (slot is deprecated)",
    );
  });

  // readClip reads an id and a path as two clips; this is readOneClip's own
  // guard, for a caller handing it one target. The id used to win in silence,
  // so a stale one pasted beside a fresh path read the stale clip and reported
  // its own slot as if that's what was asked for.
  it("refuses an id naming a different clip than path", () => {
    setupMidiClipMock({
      trackIndex: 1,
      sceneIndex: 1,
      clipId: "fresh",
      clipProps: { name: "From path" },
    });
    setupMidiClipMock({
      trackIndex: 2,
      sceneIndex: 3,
      clipId: "stale",
      clipProps: { name: "From clipId" },
    });

    expect(() => readOneClip({ path: "t1/s1", id: "stale" })).toThrow(
      "path and id name different clips; use one",
    );
  });

  // An id naming nothing is the id check's error to report, not the slot
  // check's — otherwise a dead id reads as a different clip than the path.
  it("leaves an id naming nothing to the id check", () => {
    mockNonExistentObjects();

    expect(() => readOneClip({ path: "t1/s1", id: "ghost" })).toThrow(
      'id "ghost" does not exist',
    );
  });

  it("accepts an id naming the same clip as path", () => {
    setupMidiClipMock({
      trackIndex: 1,
      sceneIndex: 1,
      clipId: "fresh",
      clipProps: { name: "Test Clip" },
    });

    expect(readOneClip({ path: "t1/s1", id: "fresh" }).name).toBe("Test Clip");
  });

  // The guard used to run on the path branch alone, so the other two spellings
  // of the same conflict read the id and dropped the location without a word.
  it.each([
    ["trackIndex/sceneIndex", { trackIndex: 1, sceneIndex: 1 }],
    ["slot", { slot: "1/1" }],
  ])("refuses an id naming a different clip than %s", (param, location) => {
    setupMidiClipMock({
      trackIndex: 1,
      sceneIndex: 1,
      clipId: "fresh",
      clipProps: { name: "From location" },
    });
    setupMidiClipMock({
      trackIndex: 2,
      sceneIndex: 3,
      clipId: "stale",
      clipProps: { name: "From id" },
    });

    expect(() => readOneClip({ ...location, id: "stale" })).toThrow(
      `${param} and id name different clips; use one`,
    );
  });

  it.each([
    ["trackIndex/sceneIndex", { trackIndex: 1, sceneIndex: 1 }],
    ["slot", { slot: "1/1" }],
  ])("accepts an id naming the same clip as %s", (_param, location) => {
    setupMidiClipMock({
      trackIndex: 1,
      sceneIndex: 1,
      clipId: "fresh",
      clipProps: { name: "Test Clip" },
    });

    expect(readOneClip({ ...location, id: "fresh" }).name).toBe("Test Clip");
  });

  // Both addressing params are published side by side ("provide this or path"),
  // so a model filling in the unused one is the expected shape — sometimes with
  // the word written out. Counting that as sent refused the call over a param
  // the caller deliberately left empty.
  it.each(["id", "path"] as const)(
    "reads the clip the other param names when %s is a coerced null",
    (param) => {
      const warn = vi.spyOn(maxConsole, "emitWarning");

      setupMidiClipMock({
        trackIndex: 1,
        sceneIndex: 1,
        clipId: "123",
        clipProps: { name: "Test Clip" },
      });

      const named = param === "id" ? { path: "t1/s1" } : { id: "123" };

      expect(readOneClip({ ...named, [param]: "null" }).name).toBe("Test Clip");
      expect(warn).toHaveBeenCalledWith(`${param} "null" names nothing`);
    },
  );

  // A permanent alias, not a migration: models reach for the prefixed spelling
  // on their own, so it keeps working.
  it("still reads a clip by the clipId alias", () => {
    setupMidiClipMock({
      trackIndex: 1,
      sceneIndex: 1,
      clipId: "123",
      clipProps: { name: "Test Clip" },
    });

    expect(readOneClip({ clipId: "123" }).name).toBe("Test Clip");
  });

  it("refuses a path sent with trackIndex or sceneIndex", async () => {
    setupMidiClipMock({ trackIndex: 1, sceneIndex: 1, clipProps: {} });

    await expect(
      readClip({ path: "t1/s1", trackIndex: 2, sceneIndex: 3 }),
    ).rejects.toThrow(
      "path names the clip on its own - don't send trackIndex or sceneIndex with it",
    );
    await expect(readClip({ path: "t1/s1", sceneIndex: 3 })).rejects.toThrow(
      "path names the clip on its own - don't send sceneIndex with it",
    );
  });
});

describe("readOneClip path param - a return track's clip slot", () => {
  beforeEach(() => {
    mockNonExistentObjects();
    registerMockObject("live_app", {
      path: "live_app",
      methods: { get_version_string: () => "13.0.0" },
    });
    setupMidiClipMock({
      path: livePath.returnTrack(0).clipSlot(1).clip(),
      clipId: "ret_clip",
      clipProps: { name: "Send loop" },
    });
  });

  it("reads the clip the id names when the path names its slot", () => {
    expect(readOneClip({ id: "ret_clip", path: "rt0/s1" })).toStrictEqual(
      expect.objectContaining({ id: "ret_clip", path: "rt0/s1" }),
    );
  });

  it("leaves an id naming nothing to the id check", () => {
    expect(() => readOneClip({ id: "ghost", path: "rt0/s1" })).toThrow(
      'id "ghost" does not exist',
    );
  });
});
