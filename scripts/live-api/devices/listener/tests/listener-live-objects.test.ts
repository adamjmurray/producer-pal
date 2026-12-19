// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import {
  DEVICE_ID,
  type Rig,
  loadListener,
  oneSecond,
  read,
} from "./listener-rig-test-helpers.ts";

// Every Live API object left pointing somewhere keeps a Live listener armed,
// and every one built costs Live until the device reloads.
describe("listener.js Live API objects", () => {
  // The song, transport and time watches, plus the slot and devices watches.
  const HELD = 5;

  function playBars(rig: Rig, from: number, count: number): void {
    for (let bar = from; bar < from + count; bar++) {
      rig.at(bar * 4);
      rig.ask({ deviceId: DEVICE_ID, op: "listener_info" });
      read(rig);
    }
  }

  function playing(): Rig {
    const rig = loadListener({}, "live_set tracks 0", [DEVICE_ID]);

    rig.otherListener("60");
    rig.setSums(oneSecond(0.01, 0.5));
    rig.playing(true);
    playBars(rig, 1, 2);

    return rig;
  }

  it("builds none per bar or request, and leaves only its watches pointing", () => {
    const rig = playing();
    const built = rig.built();

    playBars(rig, 3, 200);

    expect(rig.built()).toBe(built);
    expect(rig.pointing()).toBe(HELD);
  });

  it("builds none when it moves itself to the end, however often", () => {
    const rig = playing();
    const built = rig.built();

    for (let i = 0; i < 20; i++) {
      rig.devices([...rig.chain(), String(100 + i)]);
      rig.flush();
    }

    expect(rig.moves).toHaveLength(20);
    expect(rig.built()).toBe(built);
    expect(rig.pointing()).toBe(HELD);
  });

  it("retires the watches it replaces when it moves to another track", () => {
    const rig = playing();
    const built = rig.built();

    for (let i = 1; i <= 10; i++) {
      rig.move(`live_set tracks ${i}`, -1);
      playBars(rig, 2 + i, 1);
    }

    // A new slot and devices watch per move, and the old ones cleared.
    expect(rig.built()).toBe(built + 20);
    expect(rig.pointing()).toBe(HELD);
  });

  it("doesn't move itself when retiring a watch sets off a report", () => {
    const rig = loadListener({}, "live_set tracks 0", [DEVICE_ID]);

    rig.move("live_set tracks 1", -1);
    rig.devices([DEVICE_ID, "99"], "live_set tracks 1");
    rig.ask({ deviceId: DEVICE_ID, op: "listener_info" });
    rig.flush();

    expect(rig.moves).toStrictEqual([]);
  });
});
