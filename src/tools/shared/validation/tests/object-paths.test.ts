// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic), Claude Code (Anthropic)
// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from "vitest";
import * as maxConsole from "#src/shared/max/v8-max-console.ts";
import { parseObjectPath, type ObjectPath } from "../object-path.ts";
import {
  namedHiddenPath,
  parseObjectPathList,
  pathEntries,
  pathNamesSomething,
  requireClipPath,
  requireDeviceContainer,
  requireDevicePath,
  requireClipSlotPath,
  refuseUnparsableEntries,
  takeLanePathEntry,
  trackSegmentPath,
} from "../helpers/object-paths.ts";
import {
  parseLegacyPath,
  splitPathEntries,
} from "../helpers/object-path-lexer.ts";
import { capturedWarnings } from "#src/shared/max/v8-warning-capture.ts";
import { deviceTailNoun } from "../helpers/object-path-device-tail.ts";
import { registerLiveVersion } from "#src/tools/shared/schema/scale/tests/scale-test-helpers.ts";

describe("parseObjectPathList", () => {
  it("parses a comma-separated list in order", () => {
    expect(parseObjectPathList("t7,t8/s1,t1/d0")).toStrictEqual([
      { kind: "track", trackIndex: 7 },
      { kind: "slot", trackIndex: 8, sceneIndex: 1 },
      {
        kind: "device",
        root: { kind: "track", trackIndex: 1 },
        segments: [{ kind: "device", index: 0 }],
      },
    ]);
  });

  it("tolerates whitespace around entries", () => {
    expect(parseObjectPathList(" t7 , t8 ")).toStrictEqual([
      { kind: "track", trackIndex: 7 },
      { kind: "track", trackIndex: 8 },
    ]);
  });

  it("returns an empty list for no input", () => {
    expect(parseObjectPathList(undefined)).toStrictEqual([]);
    expect(parseObjectPathList(null)).toStrictEqual([]);
    expect(parseObjectPathList("")).toStrictEqual([]);
    expect(parseObjectPathList("   ")).toStrictEqual([]);
  });

  // An empty list reads as "the source's own track" downstream, so a param that
  // was sent but names nothing must not quietly become one.
  it("throws for a list that was sent but names nothing", () => {
    for (const input of [",", " , , "]) {
      expect(() => parseObjectPathList(input)).toThrow(/it names nothing/);
    }
  });

  it("throws on the first bad entry rather than skipping it", () => {
    expect(() => parseObjectPathList("t7,nope")).toThrow(
      /"nope" is not a track/,
    );
  });

  // What a JSON null arrives as. The caller named no destination, so read it as
  // omitted — but say so, since the schema turned a non-answer into a value.
  it("reads a coerced null as omitted, and says so", () => {
    const warn = vi.spyOn(maxConsole, "emitWarning");

    expect(parseObjectPathList("null", "toPath")).toStrictEqual([]);
    expect(warn).toHaveBeenCalledWith('toPath "null" names nothing');
  });

  // The list is cycled against a position list, so a dropped entry moves every
  // later copy onto the wrong track instead of just making one fewer.
  it("refuses a hole rather than shifting every later entry", () => {
    const warn = vi.spyOn(maxConsole, "emitWarning");

    expect(() => parseObjectPathList("t1,,t2", "toPath")).toThrow(
      'invalid toPath "t1,,t2" - it has an empty entry.',
    );

    parseObjectPathList("t1,t2", "toPath");
    expect(warn).not.toHaveBeenCalled();
  });

  // The same splitting serves toPath, which names where things go, and
  // update-clip/delete/playback's path, which names the objects to act on. It
  // used to call every entry a destination either way.
  it("does not call a source a destination", () => {
    expect(() => parseObjectPathList(",", "path")).toThrow(
      'invalid path "," - it names nothing',
    );
    expect(() => parseObjectPathList("t1,,t2", "path")).toThrow(
      'invalid path "t1,,t2" - it has an empty entry.',
    );
  });
});

describe("requireClipPath", () => {
  it("passes tracks and slots through", () => {
    const track: ObjectPath = { kind: "track", trackIndex: 7 };
    const slot: ObjectPath = { kind: "slot", trackIndex: 7, sceneIndex: 2 };

    expect(requireClipPath(track)).toBe(track);
    expect(requireClipPath(slot)).toBe(slot);
  });

  // A device path's own message talks about chains and pads, which tells a clip
  // caller nothing about what to send instead.
  it("rejects everything a clip can't occupy, in clip terms", () => {
    const cases: [string, RegExp][] = [
      ["t1/d0", /device paths hold no clips/],
      ["rt0", /return and main tracks have no arrangement clips/],
      ["mt", /return and main tracks have no arrangement clips/],
      ["s3", /a scene alone names no track/],
    ];

    for (const [path, message] of cases) {
      expect(() => requireClipPath(parseObjectPath(path))).toThrow(message);
      expect(() => requireClipPath(parseObjectPath(path))).toThrow(
        /clips go to a track \("t0"\), a take lane on it \("t0\/l0"\), or a clip slot \("t0\/s1"\)/,
      );
    }
  });

  // Well-formed, but only the tools that move or copy envelope clips take it,
  // and they read it with requireEnvelopeAwareDestination.
  it("refuses a return-track slot as a place to put a clip", () => {
    expect(() => requireClipPath(parseObjectPath("rt0/s1"), "toPath")).toThrow(
      'invalid toPath "rt0/s1" - return-track clips need Live 13',
    );

    registerLiveVersion("13.0");

    expect(() => requireClipPath(parseObjectPath("rt0/s1"), "toPath")).toThrow(
      'invalid toPath "rt0/s1" - a return-track slot is no place for this tool\'s clips',
    );
  });

  // A "+" root parses fine but names a place, not a thing, so a clip caller
  // has to be told that rather than falling into the return/main-track answer.
  it("rejects a path that names something to create", () => {
    expect(() => requireClipPath(parseObjectPath("t+"))).toThrow(
      /"t\+" adds a track, which only ppal-create-track does/,
    );
    expect(() => requireClipPath(parseObjectPath("s+"))).toThrow(
      /"s\+" adds a scene, which only ppal-create-scene does/,
    );
  });

  it("passes take lanes through, which are arrangement destinations", () => {
    expect(requireClipPath(parseObjectPath("t0/l1"))).toStrictEqual({
      kind: "take-lane",
      trackIndex: 0,
      laneIndex: 1,
    });
  });

  it("names the path in its canonical spelling, under the caller's label", () => {
    expect(() =>
      requireClipPath(parseObjectPath("mt/d0"), "destination"),
    ).toThrow(/invalid destination "mt\/d0"/);
  });
});

describe("requireClipSlotPath", () => {
  it("returns the track and scene a slot names", () => {
    expect(requireClipSlotPath(parseObjectPath("t7/s2"))).toStrictEqual({
      trackIndex: 7,
      sceneIndex: 2,
    });
  });

  it("rejects a bare track, which names no one clip", () => {
    expect(() => requireClipSlotPath(parseObjectPath("t7"))).toThrow(
      /a track has no one clip; name a clip slot as "t<track>\/s<scene>" \(e\.g\., "t7\/s0"\)/,
    );
  });

  it("rejects a take lane, which is an arrangement position", () => {
    expect(() => requireClipSlotPath(parseObjectPath("t7/l1"))).toThrow(
      /take lanes hold arrangement clips; name a clip slot as "t<track>\/s<scene>" \(e\.g\., "t7\/s0"\)/,
    );
  });

  it("rejects a non-clip path in clip terms", () => {
    expect(() => requireClipSlotPath(parseObjectPath("t1/d0"))).toThrow(
      /device paths hold no clips/,
    );
  });
});

describe("requireDeviceContainer", () => {
  it("passes tracks and device chains through", () => {
    expect(requireDeviceContainer(parseObjectPath("t0"))).toStrictEqual({
      root: { kind: "track", trackIndex: 0 },
      segments: [],
    });
    expect(requireDeviceContainer(parseObjectPath("rt1"))).toStrictEqual({
      root: { kind: "return-track", returnIndex: 1 },
      segments: [],
    });
    expect(requireDeviceContainer(parseObjectPath("mt"))).toStrictEqual({
      root: { kind: "master-track" },
      segments: [],
    });
    expect(requireDeviceContainer(parseObjectPath("t0/d1"))).toStrictEqual({
      root: { kind: "track", trackIndex: 0 },
      segments: [{ kind: "device", index: 1 }],
    });
  });

  it("rejects everything that can't hold a device", () => {
    const cases: [string, RegExp][] = [
      ["s3", /a scene holds no devices/],
      ["t0/s1", /a clip slot holds no devices/],
      ["rt0/s1", /a clip slot holds no devices/],
      ["t0/l1", /a take lane holds no devices/],
    ];

    for (const [path, message] of cases) {
      expect(() => requireDeviceContainer(parseObjectPath(path))).toThrow(
        message,
      );
      expect(() => requireDeviceContainer(parseObjectPath(path))).toThrow(
        /devices live on a track \("t0"\) or down its device chain \("t0\/d0"\)/,
      );
    }
  });
});

describe("requireDevicePath", () => {
  it("passes a device chain through", () => {
    expect(requireDevicePath(parseObjectPath("t0/d1/c2"))).toStrictEqual({
      root: { kind: "track", trackIndex: 0 },
      segments: [
        { kind: "device", index: 1 },
        { kind: "chain", index: 2 },
      ],
    });
  });

  // The bug this grammar's one parser fixes: rt0 used to fall through to the
  // device parser, which answered with a message about device indices.
  it("rejects a path that names something to create", () => {
    expect(() => requireDevicePath(parseObjectPath("rt+"))).toThrow(
      /"rt\+" adds a return track, which only ppal-create-track does/,
    );
  });

  it("rejects a bare track, naming the track the caller wrote", () => {
    expect(() => requireDevicePath(parseObjectPath("t0"))).toThrow(
      'invalid path "t0" - a track is not a device; add a device index (e.g. "t0/d0")',
    );
    expect(() => requireDevicePath(parseObjectPath("rt0"))).toThrow(
      'invalid path "rt0" - a track is not a device; add a device index (e.g. "rt0/d0")',
    );
    expect(() => requireDevicePath(parseObjectPath("mt"), "toPath")).toThrow(
      'invalid toPath "mt" - a track is not a device; add a device index (e.g. "mt/d0")',
    );
  });
});

describe("trackSegmentPath", () => {
  it("maps each track root onto its Live API path", () => {
    expect(trackSegmentPath({ kind: "track", trackIndex: 2 }).toString()).toBe(
      "live_set tracks 2",
    );
    expect(
      trackSegmentPath({ kind: "return-track", returnIndex: 1 }).toString(),
    ).toBe("live_set return_tracks 1");
    expect(trackSegmentPath({ kind: "master-track" }).toString()).toBe(
      "live_set master_track",
    );
  });
});

describe("namedHiddenPath", () => {
  // A caller moving off toSlot may send null for it; that must not read as a
  // second destination alongside a real toPath.
  it("reads a coerced null as naming nothing", () => {
    expect(namedHiddenPath("null", "toSlot")).toBeUndefined();
    expect(namedHiddenPath("undefined", "toSlot")).toBeUndefined();
  });

  it("reads a blank param as naming nothing", () => {
    expect(namedHiddenPath(undefined, "toSlot")).toBeUndefined();
    expect(namedHiddenPath("", "toSlot")).toBeUndefined();
    expect(namedHiddenPath("   ", "toSlot")).toBeUndefined();
  });

  it("says nothing about a param the caller left unset", () => {
    const warn = vi.spyOn(maxConsole, "emitWarning");

    namedHiddenPath("null", "toSlot");
    namedHiddenPath("", "toSlot");

    expect(warn).not.toHaveBeenCalled();
  });

  it("trims a param that names something", () => {
    expect(namedHiddenPath(" 2/1 ", "toSlot")).toBe("2/1");
  });

  // Every caller pairs this with a published param and asks "were both sent?",
  // so a value that names nothing has to read as unset or the pair conflicts.
  it("reads a value whose entries are all empty as naming nothing", () => {
    expect(namedHiddenPath(",", "toSlot")).toBeUndefined();
    expect(namedHiddenPath(" , , ", "toSlot")).toBeUndefined();
  });

  it("says so, since a comma is something the caller typed", () => {
    const warn = vi.spyOn(maxConsole, "emitWarning");

    namedHiddenPath(",", "toSlot");

    expect(warn).toHaveBeenCalledWith('toSlot "," names nothing');
  });

  it("keeps a value that names one entry among empties", () => {
    expect(namedHiddenPath("0/1,,2/3", "toSlot")).toBe("0/1,,2/3");
  });
});

describe("pathNamesSomething", () => {
  it("is true only when the value names an entry", () => {
    expect(pathNamesSomething("0/1")).toBe(true);
    expect(pathNamesSomething("0/1,,2/3")).toBe(true);
    expect(pathNamesSomething(",")).toBe(false);
    expect(pathNamesSomething("null")).toBe(false);
    expect(pathNamesSomething("")).toBe(false);
    expect(pathNamesSomething(undefined)).toBe(false);
  });

  it("says nothing, so a second read does not repeat the warning", () => {
    const warn = vi.spyOn(maxConsole, "emitWarning");

    pathNamesSomething(",");

    expect(warn).not.toHaveBeenCalled();
  });
});

describe("pathEntries - splitting around a coordinate", () => {
  // The one lexing rule: a `[...]` holds song positions, and both separators
  // turn up inside one — a locator name is user-typed, and a bar|beat takes
  // `±n<fraction>` offsets.
  it.each([
    ["plain paths", "t0,t1", ["t0", "t1"]],
    ["coordinates", "t0[5|1],t1[9|1]", ["t0[5|1]", "t1[9|1]"]],
    ["a comma in a locator name", "[loc:A, B],t2", ["[loc:A, B]", "t2"]],
    ["a slash in an offset", "t0[1|1-n/4]", ["t0[1|1-n/4]"]],
  ])("splits %s", (_label, input, expected) => {
    expect(pathEntries(input)).toStrictEqual(expected);
  });

  // A hole is still a hole: nothing lines up against a list whose length is a
  // guess, brackets or not.
  it("still refuses a hole in the list", () => {
    expect(() => pathEntries("t0[5|1],,t1")).toThrow("it has an empty entry");
  });
});

describe("a song position on a tool that can't take one", () => {
  // Each says why in the caller's own terms, rather than falling through to an
  // explanation about some other path shape.
  it("tells a session-clip caller a coordinate names an arrangement clip", () => {
    expect(() => requireClipSlotPath(parseObjectPath("t0[5|1]"))).toThrow(
      "a song position names one arrangement clip, not a place to put one",
    );
  });

  it("tells a device caller a coordinate names a clip", () => {
    expect(() =>
      requireDeviceContainer(parseObjectPath("t0[5|1]"), "path"),
    ).toThrow("a song position names a clip, not a device");
  });
});

describe("deviceTailNoun", () => {
  it("names the track when the chain has no segments", () => {
    expect(deviceTailNoun([])).toBe("a track");
  });

  it("names whatever the last segment names", () => {
    expect(deviceTailNoun(parseDeviceSegments("t0/d0/c1"))).toBe("a chain");
  });
});

/**
 * The device segments a path parses to.
 * @param path - A device path
 * @returns Its segments
 */
function parseDeviceSegments(path: string) {
  const parsed = parseObjectPath(path);

  return "segments" in parsed ? parsed.segments : [];
}

describe("the default label", () => {
  it("is path in a list that doesn't parse", () => {
    expect(() => parseObjectPathList("t0,nope")).toThrow(
      /^invalid path "nope" - /,
    );
  });

  it("is path in a list with a hole", () => {
    expect(() => pathEntries("t0,,t1")).toThrow(
      /^invalid path "t0,,t1" - it has an empty entry/,
    );
  });

  it("is path for a path no clip can occupy", () => {
    expect(() => requireClipPath(parseObjectPath("t1/d0"))).toThrow(
      /^invalid path "t1\/d0" - /,
    );
    expect(() => requireClipPath(parseObjectPath("rt0/s0"))).toThrow(
      /^invalid path "rt0\/s0" - /,
    );
  });

  it("is path for a path that isn't a clip slot", () => {
    expect(() => requireClipSlotPath(parseObjectPath("t0"))).toThrow(
      /^invalid path "t0" - a track has no one clip/,
    );
  });

  it("is path for a path that can't hold a device", () => {
    expect(() => requireDeviceContainer(parseObjectPath("t0/s1"))).toThrow(
      /^invalid path "t0\/s1" - /,
    );
  });
});

describe("namedHiddenPath warnings", () => {
  it("trims the value it says names nothing", () => {
    namedHiddenPath("  ,  ", "toSlot");

    expect(capturedWarnings()).toStrictEqual(['toSlot "," names nothing']);
  });
});

describe("refuseUnparsableEntries", () => {
  it("lets a value that names nothing pass without a word", () => {
    expect(() => refuseUnparsableEntries(",", "toPath")).not.toThrow();
    expect(() => refuseUnparsableEntries(" , ", "toPath")).not.toThrow();
    expect(capturedWarnings()).toStrictEqual([]);
  });
});

describe("takeLanePathEntry", () => {
  it("names the lane a path entry spells, whitespace aside", () => {
    expect(takeLanePathEntry(" t0/l1 ")).toStrictEqual({
      kind: "take-lane",
      trackIndex: 0,
      laneIndex: 1,
    });
  });

  it("answers null for anything else, and doesn't parse it", () => {
    // The legacy slot spelling would warn if it were parsed.
    expect(takeLanePathEntry("0/1")).toBeNull();
    expect(takeLanePathEntry("t0/s1")).toBeNull();
    expect(capturedWarnings()).toStrictEqual([]);
  });

  it("answers null for a path that ends like a lane but doesn't parse", () => {
    expect(takeLanePathEntry("nope/l1")).toBeNull();
  });
});

describe("splitPathEntries", () => {
  it("splits at the top level only, whatever brackets a locator name holds", () => {
    expect(splitPathEntries("t0[loc:a[b],c],t1")).toStrictEqual([
      "t0[loc:a[b],c]",
      "t1",
    ]);
  });

  it("splits after a stray closing bracket", () => {
    expect(splitPathEntries("t0],t1")).toStrictEqual(["t0]", "t1"]);
  });
});

describe("a song position on a path that has no lane for it", () => {
  it("names what a position can sit on", () => {
    expect(() => parseObjectPath("t0/d0[5|1]")).toThrow(
      new Error(
        'invalid path "t0/d0[5|1]" - a song position needs an arrangement lane; expected "t<track>", "t<track>/l<lane>", or "[5|1]" on its own',
      ),
    );
  });

  it("reads a path and a position with space around the brackets", () => {
    expect(parseObjectPath("t0 [ 5|1 ]")).toStrictEqual({
      kind: "arrangement-position",
      lane: { kind: "track", trackIndex: 0 },
      position: "5|1",
    });
  });
});

describe("parseLegacyPath", () => {
  it("teaches the new spelling unless told to be quiet", () => {
    expect(parseLegacyPath("1/2", "toSlot")).toStrictEqual({
      kind: "slot",
      trackIndex: 1,
      sceneIndex: 2,
    });
    expect(capturedWarnings()).toStrictEqual([
      'toSlot "1/2" is the old slot spelling; use "t1/s2"',
    ]);
  });

  it("says nothing when quiet", () => {
    parseLegacyPath("1/2", "toSlot", true);

    expect(capturedWarnings()).toStrictEqual([]);
  });
});
