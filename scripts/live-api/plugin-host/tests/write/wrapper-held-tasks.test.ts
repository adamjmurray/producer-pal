// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { bakedRig } from "../baked/baked-rig.ts";
import { loadWrapper, type Rig } from "../wrapper-test-helpers.ts";

// Max keeps no reference to a scheduled Task, so the wrapper must.

/**
 * @param rig - The wrapper's rig
 * @returns How many Tasks the wrapper holds
 */
function held(rig: Rig): unknown {
  return rig.run("heldTasks.size");
}

describe("wrapper wait Task", () => {
  /**
   * Starts a wait, and hands back what runs its Task once.
   * @param rig - The wrapper's rig
   * @param done - The check's body
   * @param save - The save's body
   * @returns Runs the Task
   */
  function startWait(rig: Rig, done: string, save = ""): () => void {
    rig.run(
      `busy = 1; var ready = false; finishWhen(5, 1, {}, () => { ${done} }, () => { ${save} });`,
    );

    const task = rig.tasks.at(-1);

    return () => task?.fn?.();
  }

  it("is held until the wait finishes", () => {
    const rig = loadWrapper();
    const tick = startWait(rig, "return ready;");

    expect(rig.run("[...heldTasks][0]")).toBe(rig.tasks.at(-1));

    tick();

    expect(held(rig)).toBe(1);

    rig.run("ready = true");
    tick();

    expect(held(rig)).toBe(0);
    expect(rig.run("busy")).toBe(0);
  });

  it.each([
    ["check", 'throw new Error("boom");', ""],
    ["save", "return true;", 'throw new Error("boom");'],
  ])("is let go when the %s throws", (_what, done, save) => {
    // A failed save is still answered.
    const rig = loadWrapper("Plug", undefined, undefined, {
      messnamed: () => {},
    });
    const tick = startWait(rig, done, save);

    expect(held(rig)).toBe(1);

    tick();

    expect(held(rig)).toBe(0);
    expect(rig.run("busy")).toBe(0);
  });
});

describe("wrapper remote script timeout Task", () => {
  it.each([
    ["the script answers", 200],
    ["the script refuses", 404],
  ])("is let go when %s", (_why, status) => {
    const { rig, requests } = bakedRig();

    rig.run('askPorts("/x", "{}", [1], () => {}, () => {})');

    expect(held(rig)).toBe(1);

    requests[0]?.answer(status, "{}");

    expect(held(rig)).toBe(0);
  });

  it("is let go when it fires", () => {
    const { rig } = bakedRig();

    rig.run('askPorts("/x", "{}", [1], () => {}, () => {})');
    rig.tasks.at(-1)?.fn?.();

    expect(held(rig)).toBe(0);
  });
});
