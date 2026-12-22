// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { loadWrapper, SAVED, type Rig } from "../wrapper-test-helpers.ts";

const BAKED = { load: { file: "Plug" }, slots: {} };

// Records what confirmRestore schedules, from a device not yet adopted.
function confirmed(rig: Rig, state: string): string[] {
  rig.run(`
    globalThis.scheduled = [];
    initTask.schedule = () => globalThis.scheduled.push("init");
    bakedPushTask.schedule = () => globalThis.scheduled.push("push");
    ${state}
    confirmRestore(${JSON.stringify(SAVED)});
  `);

  // Through JSON: the array is from another realm.
  return JSON.parse(rig.run("JSON.stringify(globalThis.scheduled)") as string);
}

describe("wrapper adopts as soon as a confirmed restore lands", () => {
  const notAdopted = "adopted = false; adopting = false;";

  it("adopts a generated device, and pushes its dials a tick later", () => {
    const rig = loadWrapper("Plug", undefined, BAKED);

    expect(confirmed(rig, notAdopted)).toStrictEqual(["init", "push"]);
  });

  it("only pushes the dials of a generated device that has adopted", () => {
    const rig = loadWrapper("Plug", undefined, BAKED);

    expect(confirmed(rig, "adopted = true; adopting = true;")).toStrictEqual([
      "push",
    ]);
  });

  it("only pushes the dials of a generated device that is adopting", () => {
    const rig = loadWrapper("Plug", undefined, BAKED);

    expect(confirmed(rig, "adopted = false; adopting = true;")).toStrictEqual([
      "push",
    ]);
  });

  it("adopts a plug-in host device that has not adopted yet", () => {
    expect(confirmed(loadWrapper(), notAdopted)).toStrictEqual(["init"]);
  });

  it("schedules nothing for a plug-in host device that has adopted", () => {
    const rig = loadWrapper();

    expect(confirmed(rig, "adopted = true; adopting = true;")).toStrictEqual(
      [],
    );
  });

  it("leaves adoption alone while it is under way", () => {
    const rig = loadWrapper();

    expect(confirmed(rig, "adopted = false; adopting = true;")).toStrictEqual(
      [],
    );
  });
});
