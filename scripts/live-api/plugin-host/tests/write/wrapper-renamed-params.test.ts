// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

// A plug-in can reorder its params after they were last listed, so a request
// that takes a name reads the names again.

import { beforeEach, describe, expect, it } from "vitest";
import { loadWrapper, type Rig } from "../wrapper-test-helpers.ts";

describe("wrapper params reordered since they were last listed", () => {
  let rig: Rig;
  let values: Record<number, number>;
  let listed: number;

  beforeEach(() => {
    values = { 1: 0.2, 2: 0.2 };
    listed = 0;
    rig = loadWrapper("Plug", (_outlet, message, value) => {
      if (message === "params") {
        listed++;
      } else if (message === "get") {
        const index = Number(value);
        const at = values[index] ?? 0;

        rig.run(`pval(${index}, ${at}, "${(at * 100).toFixed(0)}")`);
      } else if (typeof message === "number") {
        values[message] = Number(value);
      }
    });
    rig.nameParams("Cutoff", "Volume");
    rig.run("readParams({})");
    rig.nameParams("Volume", "Cutoff");
    // As the wrapper is left: listed before the plug-in swapped them.
    rig.run('state.names = ["Cutoff", "Volume"]');
    listed = 0;
  });

  const json = (code: string): unknown =>
    JSON.parse(rig.run(`JSON.stringify(${code})`) as string);

  it("writes the param that has the name now, listing them once", () => {
    const entries = JSON.stringify([
      { name: "Cutoff", text: "100", number: 100, bare: true },
      { name: "Volume", text: "50", number: 50, bare: true },
    ]);

    expect(json(`writeParams(${entries})`)).toStrictEqual([
      expect.objectContaining({
        ok: true,
        index: 2,
        name: "Cutoff",
        display: "100",
      }),
      expect.objectContaining({
        ok: true,
        index: 1,
        name: "Volume",
        display: "50",
      }),
    ]);
    expect(values).toStrictEqual({ 1: 0.5, 2: 1 });
    expect(listed).toBe(1);
  });

  it("sets, looks up and finds that one too", () => {
    json('setParams([{ name: "Cutoff", value: 0.75 }])');
    expect(values).toStrictEqual({ 1: 0.2, 2: 0.75 });

    rig.run('state.names = ["Cutoff", "Volume"]');
    expect(json('lookupName({ name: "Cutoff" })')).toStrictEqual({
      matches: [{ index: 2, name: "Cutoff" }],
    });

    rig.run('state.names = ["Cutoff", "Volume"]');
    expect(
      json('findValues({ name: "Cutoff", values: [{ text: "25" }] })'),
    ).toStrictEqual(expect.objectContaining({ index: 2, name: "Cutoff" }));
  });

  it("maps a slot to that one", () => {
    rig.run("slotsReady = true; saveSlots = () => {}");

    expect(json('mapSlot({ slot: 3, name: "Cutoff" })')).toStrictEqual(
      expect.objectContaining({
        slot: 3,
        index: 2,
        name: "Cutoff",
      }),
    );
  });

  it("names a slot's param as the plug-in does now when nothing changes", () => {
    rig.run("slotsReady = true; readSlots = () => slots");
    rig.run('slots = { 3: { index: 1, name: "Cutoff", file: "Plug" } }');

    expect(json('mapSlot({ slot: 3, name: "Volume" })')).toStrictEqual({
      slot: 3,
      index: 1,
      name: "Volume",
      dialSet: false,
      unchanged: true,
    });
  });
});
