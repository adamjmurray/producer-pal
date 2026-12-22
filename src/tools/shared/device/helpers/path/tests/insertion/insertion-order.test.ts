// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// Which later entries of a path list are refused as spelled through a chain an
// earlier one renumbered, and which are skipped before that is asked.

import "#src/live-api-adapter/live-api-extensions.ts";

import { beforeEach, describe, expect, it } from "vitest";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import { children } from "#src/test/mocks/mock-live-api.ts";
import {
  mockNonExistentObjects,
  registerMockObject,
} from "#src/test/mocks/mock-registry.ts";
import {
  type InsertionEntry,
  type InsertionWords,
  validateInsertionOrder,
} from "../../insertion-order.ts";

const MOVE: InsertionWords = { param: "toPath", verb: "move to" };

/**
 * One entry that inserts a device and renumbers nothing by itself.
 * @param path - Where the device goes
 * @param rest - Other entry fields
 * @returns The entry
 */
function entry(
  path: string,
  rest: Partial<InsertionEntry> = {},
): InsertionEntry {
  return { path, appendRenumbers: false, ...rest };
}

/**
 * Register a track's device list.
 * @param track - The track index
 * @param ids - Mock ids of its devices
 */
function registerTrack(track: number, ...ids: string[]): void {
  registerMockObject(`track-${track}`, {
    path: livePath.track(track),
    type: "Track",
    properties: { devices: children(...ids) },
  });
}

/**
 * Register a chain with the devices it holds.
 * @param id - Mock id of the chain
 * @param path - Its Live path
 * @param properties - Extra properties
 * @param devices - Mock ids of its devices
 */
function registerChain(
  id: string,
  path: { toString: () => string },
  properties: Record<string, unknown>,
  devices: string[] = [],
): void {
  registerMockObject(id, {
    path: String(path),
    type: "Chain",
    properties: { devices: children(...devices), ...properties },
  });
}

describe("validateInsertionOrder", () => {
  // t0: an EQ (no chains) and a rack of two chains: c0 holds a device, c1 none.
  // t1: a drum rack, pad C1 on chains 0 and 2 and pad D1 on chain 1.
  beforeEach(() => {
    mockNonExistentObjects();
    registerTrack(0, "eq", "rack");
    registerMockObject("eq", {
      path: livePath.track(0).device(0),
      type: "Device",
      properties: { can_have_chains: 0, can_have_drum_pads: 0 },
    });
    registerMockObject("rack", {
      path: livePath.track(0).device(1),
      type: "RackDevice",
      properties: {
        can_have_chains: 1,
        can_have_drum_pads: 0,
        chains: children("rack-c0", "rack-c1"),
      },
    });
    registerChain("rack-c0", livePath.track(0).device(1).chain(0), {}, ["x"]);
    registerChain("rack-c1", livePath.track(0).device(1).chain(1), {});
    registerMockObject("x", {
      path: livePath.track(0).device(1).chain(0).device(0),
    });

    registerTrack(1, "kit");
    registerMockObject("kit", {
      path: livePath.track(1).device(0),
      type: "RackDevice",
      properties: {
        can_have_chains: 1,
        can_have_drum_pads: 1,
        chains: children("kit-c0", "kit-c1", "kit-c2", "kit-c3"),
      },
    });
    // Chain 0 holds a rack of its own with an empty chain; the catch-all chain
    // holds one device.
    registerChain(
      "kit-c0",
      livePath.track(1).device(0).chain(0),
      { in_note: 36 },
      ["nested"],
    );
    registerChain("kit-c1", livePath.track(1).device(0).chain(1), {
      in_note: 38,
    });
    registerChain("kit-c2", livePath.track(1).device(0).chain(2), {
      in_note: 36,
    });
    registerChain(
      "kit-c3",
      livePath.track(1).device(0).chain(3),
      { in_note: -1 },
      ["catch-all-device"],
    );
    registerMockObject("catch-all-device", {
      path: livePath.track(1).device(0).chain(3).device(0),
    });
    registerMockObject("nested", {
      path: livePath.track(1).device(0).chain(0).device(0),
      type: "RackDevice",
      properties: {
        can_have_chains: 1,
        can_have_drum_pads: 0,
        chains: children("nested-c0"),
      },
    });
    registerChain(
      "nested-c0",
      livePath.track(1).device(0).chain(0).device(0).chain(0),
      {},
    );
  });

  describe("a slot in a chain an earlier entry fills", () => {
    it("refuses a later slot in the chain after an insert", () => {
      expect(() =>
        validateInsertionOrder([entry("t0/d1/c0/d0"), entry("t0/d1/c0/d1")]),
      ).toThrow(
        'path entry "t0/d1/c0/d1" is spelled through "t0/d1/c0", which the insert at "t0/d1/c0/d0" renumbers. Make these calls separately.',
      );
    });

    it("lets one entry through without asking", () => {
      expect(() =>
        validateInsertionOrder([entry("t0/d1/c0/d0")]),
      ).not.toThrow();
    });

    it("refuses a rack inside a chain an insert renumbered", () => {
      expect(() =>
        validateInsertionOrder([
          entry("t0/d1/c0/d0"),
          entry("t0/d1/c0/d0/c0/d0"),
        ]),
      ).toThrow('path entry "t0/d1/c0/d0/c0/d0" is spelled through "t0/d1/c0"');
    });

    it("lets entries into different chains be", () => {
      expect(() =>
        validateInsertionOrder([entry("t0/d1/c0/d0"), entry("t0/d1/c1/d0")]),
      ).not.toThrow();
    });

    it("does not read a chain of the same name as a parent of it", () => {
      expect(() =>
        validateInsertionOrder([entry("t0/d1/c1/d0"), entry("t0/d1/c10/d0")]),
      ).not.toThrow();
    });

    it("names the words of a move in the refusal", () => {
      expect(() =>
        validateInsertionOrder(
          [entry("t0/d1/c0/d0"), entry("t0/d1/c0/d1")],
          MOVE,
        ),
      ).toThrow(
        'toPath entry "t0/d1/c0/d1" is spelled through "t0/d1/c0", which the move to "t0/d1/c0/d0" renumbers.',
      );
    });

    it("lets a second slot 0 into an empty chain be: nothing was pushed", () => {
      expect(() =>
        validateInsertionOrder([entry("t0/d1/c1/d0"), entry("t0/d1/c1/d0")]),
      ).not.toThrow();
    });

    it("counts a slot an earlier entry filled in an empty chain", () => {
      // c1 is empty: d0 fills it, so d1 is the end and d0 reads through it.
      expect(() =>
        validateInsertionOrder([
          entry("t0/d1/c1/d0"),
          entry("t0/d1/c1/d1"),
          entry("t0/d1/c1/d0"),
        ]),
      ).toThrow('path entry "t0/d1/c1/d0" is spelled through "t0/d1/c1"');
    });

    it("refuses a later slot after an append only when the append renumbers", () => {
      const append =
        (appendRenumbers: boolean): (() => void) =>
        () =>
          validateInsertionOrder([
            entry("t0/d1/c0/d+", { appendRenumbers }),
            entry("t0/d1/c0/d0"),
          ]);

      expect(append(true)).toThrow(
        'path entry "t0/d1/c0/d0" is spelled through "t0/d1/c0", which the insert at "t0/d1/c0/d+" renumbers.',
      );
      expect(append(false)).not.toThrow();
    });

    it("treats the end of a chain as a slot an insert there renumbers", () => {
      // c0 holds one device, so d1 is the end: it is there, and it pushes d0 on.
      expect(() =>
        validateInsertionOrder([entry("t0/d1/c0/d1"), entry("t0/d1/c0/d0")]),
      ).toThrow('path entry "t0/d1/c0/d0" is spelled through "t0/d1/c0"');
    });

    it("skips a slot past the end of the chain", () => {
      // d2 is past the end of c0's one device: refused on its own turn, so it
      // moves nothing and d0 after it is in order.
      expect(() =>
        validateInsertionOrder([entry("t0/d1/c0/d2"), entry("t0/d1/c0/d0")]),
      ).not.toThrow();
    });
  });

  describe("a move to a container that is not there yet", () => {
    // The same entry twice: when the first is not skipped it renumbers the
    // slot the second names, and when it is skipped, so is the second.
    const twice =
      (path: string): (() => void) =>
      () =>
        validateInsertionOrder([entry(path), entry(path)], MOVE);

    it.each([
      ["a chain a plain rack will make", "t0/d1/c5/d0"],
      ["a pad a drum rack will make", "t1/d0/pE1/d0"],
      ["a layer a pad will make", "t1/d0/pC1/c5/d0"],
      ["a pad whose layer will be made too", "t1/d0/pE1/c0/d0"],
    ])("is made, so it counts: %s", (_, path) => {
      expect(twice(path)).toThrow(`toPath entry "${path}" is spelled through`);
    });

    it.each([
      ["a track that is not there", "t9/d0"],
      ["a device that is not there", "t0/d7/c0/d0"],
      ["a chain straight on a track", "t0/c5/d0"],
      ["a pad straight on a track", "t0/pC1/d0"],
      ["a chain on a device with none", "t0/d0/c5/d0"],
      ["a chain on a drum rack", "t1/d0/c9/d0"],
      ["a return chain on a rack", "t0/d1/rc5/d0"],
      ["a pad on a plain rack", "t0/d1/pE1/d0"],
      ["a device missing in a pad's layer", "t1/d0/pC1/d5/c0/d0"],
      ["a chain on a device inside a rack", "t0/d1/c0/d0/c5/d0"],
    ])("is skipped when nothing will make it: %s", (_, path) => {
      expect(twice(path)).not.toThrow();
    });

    it("leaves nothing renumbered when its entry is skipped", () => {
      const from = { device: "live_set tracks 0 devices 1 chains 0 devices 0" };

      expect(() =>
        validateInsertionOrder(
          [entry("t9/d0", { from }), entry("t0/d1/c0/d0")],
          MOVE,
        ),
      ).not.toThrow();
    });
  });

  describe("what a move leaves behind", () => {
    const from = { device: "live_set tracks 0 devices 1 chains 0 devices 0" };

    it("renumbers the chain it left", () => {
      expect(() =>
        validateInsertionOrder(
          [entry("t1/d+", { from }), entry("t0/d1/c0/d0")],
          MOVE,
        ),
      ).toThrow(
        'toPath entry "t0/d1/c0/d0" is spelled through "t0/d1/c0", which the move of it renumbers.',
      );
    });

    it("names what moved when the call did", () => {
      expect(() =>
        validateInsertionOrder(
          [entry("t1/d+", { from, named: 'id "x"' }), entry("t0/d1/c0/d0")],
          MOVE,
        ),
      ).toThrow('which the move of id "x" renumbers.');
    });

    it("finds the chain of a device whose index has two digits", () => {
      expect(() =>
        validateInsertionOrder(
          [
            entry("t1/d+", {
              from: {
                device: "live_set tracks 0 devices 1 chains 0 devices 12",
              },
            }),
            entry("t0/d1/c0/d0"),
          ],
          MOVE,
        ),
      ).toThrow('is spelled through "t0/d1/c0"');
    });
  });

  describe("a drum pad", () => {
    it("reads a pad's chain by the note the pad answers to", () => {
      // C1 has two layers: c1 is the rack's chain 2, which holds no device.
      expect(() =>
        validateInsertionOrder([
          entry("t1/d0/pC1/c1/d0"),
          entry("t1/d0/pC1/c1/d0"),
        ]),
      ).not.toThrow();
      expect(() =>
        validateInsertionOrder([
          entry("t1/d0/pC1/c0/d0"),
          entry("t1/d0/pC1/c0/d0"),
        ]),
      ).toThrow('path entry "t1/d0/pC1/c0/d0" is spelled through');
    });

    it("reads the first layer when a pad is spelled with no chain", () => {
      expect(() =>
        validateInsertionOrder([
          entry("t1/d0/pC1/d0"),
          entry("t1/d0/pC1/c0/d0"),
        ]),
      ).toThrow('path entry "t1/d0/pC1/c0/d0" is spelled through "t1/d0/pC1"');
    });

    it("finds the catch-all pad's chain", () => {
      // It holds one device, so d5 is past the end and moves nothing.
      expect(() =>
        validateInsertionOrder([entry("t1/d0/p*/d5"), entry("t1/d0/p*/d0")]),
      ).not.toThrow();
    });

    it("finds a nested rack's chain below a pad's chain", () => {
      // Its chain is empty, so a second slot 0 there pushes nothing.
      expect(() =>
        validateInsertionOrder([
          entry("t1/d0/pC1/c0/d0/c0/d0"),
          entry("t1/d0/pC1/c0/d0/c0/d0"),
        ]),
      ).not.toThrow();
    });

    it("answers a path through a pad's chain that is not there", () => {
      expect(() =>
        validateInsertionOrder([
          entry("t1/d0/pE1/c0/d0/c0/d0"),
          entry("t1/d0/pE1/c0/d0/c0/d0"),
        ]),
      ).toThrow('path entry "t1/d0/pE1/c0/d0/c0/d0" is spelled through');
    });

    it("names one pad by its note however it is spelled", () => {
      expect(() =>
        validateInsertionOrder([
          entry("t1/d0/pC1/c0/d0"),
          entry("t1/d0/pc1/c0/d1"),
        ]),
      ).toThrow('path entry "t1/d0/pc1/c0/d1" is spelled through');
    });

    it("keeps a pad's layer apart from one not made yet", () => {
      expect(() =>
        validateInsertionOrder([
          entry("t1/d0/pC1/c5/d0"),
          entry("t1/d0/pC1/c5/d0/c0/d0"),
        ]),
      ).toThrow('path entry "t1/d0/pC1/c5/d0/c0/d0" is spelled through');
    });
  });

  describe("a pad move", () => {
    const fromPad = (pad: string): InsertionEntry["from"] => ({ pad });

    it("lets pads swap: each is named by its note, not its layers", () => {
      expect(() =>
        validateInsertionOrder(
          [
            entry("t1/d0/pC1", { from: fromPad("t1/d0/pD1") }),
            entry("t1/d0/pD1", { from: fromPad("t1/d0/pC1") }),
          ],
          MOVE,
        ),
      ).not.toThrow();
    });

    it.each(["t1/d0/pC1/d0", "t1/d0/pC1/d+", "t1/d0/pC1/c+"])(
      "refuses %s after a move onto the same pad: it is no bare pad",
      (path) => {
        expect(() =>
          validateInsertionOrder(
            [
              entry("t1/d0/pC1", { from: fromPad("t1/d0/pD1") }),
              entry(path, { from: fromPad("t1/d0/pE1") }),
            ],
            MOVE,
          ),
        ).toThrow(
          `toPath entry "${path}" is spelled through "t1/d0/pC1", which the move to "t1/d0/pC1" renumbers.`,
        );
      },
    );

    it("refuses a device put on a pad's first layer after a pad move onto it", () => {
      expect(() =>
        validateInsertionOrder(
          [
            entry("t1/d0/pC1", { from: fromPad("t1/d0/pD1") }),
            entry("t1/d0/pC1"),
          ],
          MOVE,
        ),
      ).toThrow(
        'toPath entry "t1/d0/pC1" is spelled through "t1/d0/pC1", which the move to "t1/d0/pC1" renumbers.',
      );
    });
  });

  it("does not read c10 as inside c1", () => {
    // c1 exists and c10 does not, so they are compared by spelling.
    expect(() =>
      validateInsertionOrder([
        entry("t0/d1/c1/d+", { appendRenumbers: true }),
        entry("t0/d1/c10/d0"),
      ]),
    ).not.toThrow();
  });
});
