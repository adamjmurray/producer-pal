// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { beforeEach, describe, expect, it } from "vitest";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import { children } from "#src/test/mocks/mock-live-api.ts";
import {
  mockNonExistentObjects,
  type RegisteredMockObject,
  registerMockObject,
} from "#src/test/mocks/mock-registry.ts";
import { newTargetNotes } from "#src/tools/shared/helpers/target-notes.ts";
import {
  moveDrumChainToPath,
  noteLayeredLanding,
} from "../../helpers/move-drum-chain.ts";
import "#src/live-api-adapter/live-api-extensions.ts";

describe("moveDrumChainToPath", () => {
  let chain: RegisteredMockObject;

  beforeEach(() => {
    registerMockObject("drumrack-id", {
      path: livePath.track(0).device(0),
      type: "RackDevice",
      properties: {
        can_have_drum_pads: 1,
        chains: children("chain-0"),
      },
    });

    chain = registerMockObject("chain-0", {
      path: livePath.track(0).device(0).chain(0),
      type: "DrumChain",
      properties: { in_note: 36 },
    });
  });

  it("says what the track holds when toPath names nothing by type", () => {
    registerMockObject("track-0", {
      path: livePath.track(0),
      properties: { devices: children("drumrack-id") },
    });

    const notes = newTargetNotes();

    moveDrumChainToPath([LiveAPI.from(chain.path)], "t0/afx0/pD1", notes);

    expect(notes).toStrictEqual({
      said: ['nothing at toPath "t0/afx0/pD1": t0 has no audio effects'],
      refused: ["toPath"],
      unlanded: [],
    });
    expect(chain.set).not.toHaveBeenCalled();
  });

  it("should skip when toPath has out-of-range note", () => {
    const chainApi = LiveAPI.from(chain.path);
    const notes = newTargetNotes();

    // G9 is note 139, past MIDI's 127, so no pad answers to it.
    moveDrumChainToPath([chainApi], "t0/d0/pG9", notes);

    expect(notes.said).toContain('toPath "t0/d0/pG9" is not a drum pad path');
    expect(chain.set).not.toHaveBeenCalled();
  });

  it("refuses the catch-all pad, which Live can't set a chain to", () => {
    const notes = newTargetNotes();

    moveDrumChainToPath([LiveAPI.from(chain.path)], "t0/d0/p*", notes);

    expect(notes).toStrictEqual({
      said: [
        'cannot move a drum chain to the catch-all pad "t0/d0/p*" — ' +
          'Live has no way to set a chain to "all notes"',
      ],
      refused: ["toPath"],
      unlanded: [],
    });
    expect(chain.set).not.toHaveBeenCalled();
  });

  it("refuses a pad in another rack, and says to move the device", () => {
    const notes = newTargetNotes();

    moveDrumChainToPath([LiveAPI.from(chain.path)], "t0/d1/pD1", notes);

    expect(notes).toStrictEqual({
      said: [
        'toPath "t0/d1/pD1" does not name a pad in this rack, and a pad move ' +
          "stays within one rack; move the pad's device instead " +
          "(update-device on the device path)",
      ],
      refused: ["toPath"],
      unlanded: [],
    });
    expect(chain.set).not.toHaveBeenCalled();
  });

  it("moves each chain and says so as it goes", () => {
    const landed: string[] = [];

    moveDrumChainToPath(
      [LiveAPI.from(chain.path)],
      "t0/d0/pD1",
      newTargetNotes((phrase) => landed.push(phrase)),
    );

    expect(chain.set).toHaveBeenCalledExactlyOnceWith("in_note", 38);
    expect(landed).toStrictEqual(["move"]);
  });

  it("finds the rack of a chain numbered past 9", () => {
    registerMockObject("chain-12", {
      path: livePath.track(0).device(0).chain(12),
      type: "DrumChain",
      properties: { in_note: 36 },
    });
    const notes = newTargetNotes();

    moveDrumChainToPath(
      [LiveAPI.from(livePath.track(0).device(0).chain(12))],
      "t0/d0/pD1",
      notes,
    );

    expect(notes.said).toStrictEqual([]);
  });

  it("says nothing about layering when a chain didn't move", () => {
    const entry: { id: string; detail?: string } = { id: "chain-0" };

    noteLayeredLanding(
      entry,
      { chains: [LiveAPI.from(chain.path)], fromNote: 36 },
      "t0/d0/pC1",
      new Set(),
    );

    expect(entry).toStrictEqual({ id: "chain-0" });
  });

  it("says nothing about layering for chains that are gone by the end of the call", () => {
    mockNonExistentObjects();

    const entry: { id: string; detail?: string } = { id: "chain-0" };

    noteLayeredLanding(
      entry,
      { chains: [LiveAPI.from("gone")], fromNote: 36 },
      "t0/d0/pD1",
      new Set(),
    );

    expect(entry).toStrictEqual({ id: "chain-0" });
  });
});
