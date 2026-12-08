// Producer Pal
// Copyright (C) 2026 Adam Murray, joyshmitz
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { loadWrapper, type Rig } from "../wrapper-test-helpers.ts";

describe("wrapper unmapSlot", () => {
  it("refuses with no plug-in loaded, keeping the stored mappings", () => {
    const rig = loadWrapper(null);

    rig.run("slotsReady = true");

    // The rig has no vstslots object, so a save would throw something else.
    expect(() => rig.run("unmapSlot({ slot: 1 })")).toThrow(
      "no plug-in loaded",
    );
  });
});

describe("wrapper slot routing", () => {
  it("points each slot's prepend at its param, once", () => {
    const rig = loadWrapper();

    rig.run('routeSlots({ "3": { index: 206 } })');

    expect(rig.prepends).toHaveLength(128);
    expect(rig.prepends).toContainEqual(["slotprep3", "set", 206]);
    expect(rig.prepends).toContainEqual(["slotprep4", "set", "ignore"]);

    rig.prepends.length = 0;
    rig.run('routeSlots({ "3": { index: 206 } })');
    expect(rig.prepends).toHaveLength(0);

    rig.run("routeSlots({})");
    expect(rig.prepends).toStrictEqual([["slotprep3", "set", "ignore"]]);
  });

  it("takes a slot param's echo as a slot write, not an edit", () => {
    const rig = loadWrapper();

    rig.run('routeSlots({ "3": { index: 206 } })');
    rig.run("playing = true");
    rig.run('pval(206, 0.5, "718")');

    expect(rig.run("slotWriteAt > 0")).toBe(true);
    expect(rig.run("edited")).toBe(false);

    rig.run('pval(207, 0.5, "1")');
    expect(rig.run("edited")).toBe(true);
  });

  it("takes a slot param's change as an edit while stopped", () => {
    const rig = loadWrapper();

    rig.run('routeSlots({ "3": { index: 206 } })');
    rig.run('pval(206, 0.5, "718")');

    expect(rig.run("slotWriteAt")).toBe(0);
    expect(rig.run("edited")).toBe(true);
  });

  it("takes a stopped change that matches the slot's dial as a slot write", () => {
    const rig = loadWrapper();

    rig.dials.slotdial3 = 0.2;
    rig.run('routeSlots({ "3": { index: 206 } })');
    rig.run('pval(206, 0.20001, "100")');

    expect(rig.run("edited")).toBe(false);
  });

  it("adopts a stopped slot change that slot writes follow", () => {
    const rig = loadWrapper();

    rig.run("lastSaved = '{}'; savedAt = 1");
    rig.run('routeSlots({ "3": { index: 206 } })');
    rig.run('pval(206, 0.5, "718")');
    rig.run("playing = true");
    rig.run('pval(206, 0.6, "800")');
    rig.run('saveState("edit")');

    expect(rig.writes).toHaveLength(0);
  });

  it("saves a stopped preset change that moves one slot's param and not another's", () => {
    // One preset change reports every param: slot 3's moved, slot 4's matches
    // its dial, and the rest of the patch changed too.
    const rig = stoppedPresetChange();

    rig.run('pval(207, 0.5, "1")');
    rig.run('saveState("edit")');

    expect(rig.writes).toHaveLength(1);
  });

  it("saves a stopped preset change that moves only slot params", () => {
    const rig = stoppedPresetChange();

    rig.run('saveState("edit")');

    expect(rig.writes).toHaveLength(1);
  });

  it("adopts a playback start whose plug-in also moves a param no slot drives", () => {
    const rig = loadWrapper();

    rig.run("lastSaved = '{}'; savedAt = 1");
    rig.run('routeSlots({ "3": { index: 206 } })');
    // Live's first slot value lands before it reports playing.
    rig.run('pval(206, 0.5, "718")');
    rig.run('onTransport(["is_playing", 1])');
    rig.run('pval(206, 0.6, "800")');
    rig.run('pval(207, 0.5, "1")');
    rig.run('saveState("edit")');

    expect(rig.writes).toHaveLength(0);
  });

  it("saves a window edit during playback after an older stopped slot change", () => {
    const rig = loadWrapper();

    // A stopped slot change long before, which left nothing to save.
    rig.run("lastSaved = '{}'; savedAt = 1; slotEditAt = 2");
    rig.run('routeSlots({ "3": { index: 206 } })');
    rig.run('onTransport(["is_playing", 1])');
    rig.run('pval(206, 0.6, "800")');
    rig.run('pval(207, 0.5, "1")');
    rig.run('saveState("edit")');

    expect(rig.writes).toHaveLength(1);
  });

  it("saves a later window edit in a playback whose start saved nothing", () => {
    const rig = loadWrapper();

    rig.run("lastSaved = stateOf(); savedAt = 1");
    rig.run('routeSlots({ "3": { index: 206 } })');
    rig.run('pval(206, 0.5, "718")');
    rig.run('onTransport(["is_playing", 1])');
    rig.run('pval(206, 0.6, "800")');
    // The start's flush finds nothing changed.
    rig.run('saveState("edit")');
    rig.mirror.state = '{"snapshot":{"a":2}}';
    rig.run('pval(207, 0.5, "1")');
    rig.run('saveState("edit")');

    expect(rig.writes).toHaveLength(1);
  });

  it("saves a stopped preset change after slot writes that left the state as saved", () => {
    const rig = loadWrapper();

    rig.run("lastSaved = stateOf(); savedAt = 1");
    rig.run('routeSlots({ "3": { index: 206 } })');
    rig.run("playing = true");
    rig.run('pval(206, 0.6, "800")');
    rig.run('onTransport(["is_playing", 0])');
    // The automation ended where it started: nothing to save.
    rig.run('saveState("poll")');
    // A preset change that reports no param.
    rig.mirror.state = '{"snapshot":{"a":2}}';
    rig.run('saveState("poll")');

    expect(rig.writes).toHaveLength(1);
  });

  it("spends a stopped slot change when its save fails", () => {
    const rig = loadWrapper();

    rig.run('slotEditAt = 5; stateOf = () => { throw new Error("x"); }');
    rig.run('saveState("edit")');

    expect(rig.run("slotEditAt")).toBe(0);
  });

  it("saves a stopped slot change that no slot write follows", () => {
    const rig = loadWrapper();

    rig.run("lastSaved = '{}'; savedAt = 1");
    rig.run('routeSlots({ "3": { index: 206 } })');
    rig.run('pval(206, 0.5, "718")');
    rig.run('saveState("edit")');

    expect(rig.writes).toHaveLength(1);
  });

  it("takes any slot param change just after a stop as a slot write", () => {
    const rig = loadWrapper();

    rig.run('routeSlots({ "3": { index: 206 } })');
    rig.run("playing = true");
    rig.run('onTransport(["is_playing", 0])');
    rig.run('pval(206, 0.5, "718")');

    expect(rig.run("edited")).toBe(false);
  });
});

/**
 * A stopped wrapper whose plug-in reported a preset change: slot 3's param
 * moved and slot 4's matches its dial.
 * @returns The rig
 */
function stoppedPresetChange(): Rig {
  const rig = loadWrapper();

  rig.dials.slotdial4 = 0.3;
  rig.run("lastSaved = '{}'; savedAt = 1");
  rig.run('routeSlots({ "3": { index: 206 }, "4": { index: 300 } })');
  rig.run('pval(206, 0.5, "718")');
  rig.run('pval(300, 0.3, "30")');

  return rig;
}
