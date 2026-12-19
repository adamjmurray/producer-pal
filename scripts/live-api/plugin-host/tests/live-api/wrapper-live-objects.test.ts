// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { beforeEach, describe, expect, it } from "vitest";
import { bakedRig, type BakedRig } from "../baked/baked-rig.ts";
import { loadWrapper } from "../wrapper-test-helpers.ts";

// Every Live API object left pointing somewhere keeps a Live listener armed,
// and every one built costs Live until the device reloads. Every host in the
// Set hears every request, so a host must build none per request.
describe("wrapper.js Live API objects", () => {
  // The transport and device name watches.
  const HELD = 2;
  const N = 50;
  const CHANGES = JSON.stringify([
    { param: 1, value: 0.8, was: 0.2 },
    { param: 2, value: 0.5, was: 0.1 },
  ]);

  let b: BakedRig;
  let warm: number;

  const ask = (deviceId: string): void => {
    b.rig.run(
      `request(1, ${JSON.stringify(JSON.stringify({ deviceId, op: "info" }))})`,
    );
  };

  const replies = (): unknown => b.rig.run("replies");

  // Does each kind of lookup once, so the probe exists.
  beforeEach(() => {
    b = bakedRig();
    b.rig.run(`
      globalThis.replies = 0;
      reply = () => replies++;
      liveReady = false;
      liveready();
    `);
    ask("1");
    b.rig.run(`dialHasAutomation(1); setDialsByApi(${CHANGES})`);
    warm = b.live.objects.built;
  });

  const expectNoneBuilt = (): void => {
    expect(b.live.objects.built).toBe(warm);
    expect(b.live.objects.pointing()).toBe(HELD);
  };

  it("builds none per request, addressed to it or to another device", () => {
    for (let i = 0; i < N; i++) {
      ask("1");
      ask("2");
    }

    expect(replies()).toBe(N + 1);
    // The watches, and one object every lookup reuses.
    expect(warm).toBe(HELD + 1);
    expectNoneBuilt();
  });

  it("builds none per dial write through the Live API", () => {
    for (let i = 0; i < N; i++) {
      b.rig.run(`setDialsByApi(${CHANGES})`);
    }

    expect(b.live.sets).toHaveLength(2 * (N + 1));
    expectNoneBuilt();
  });

  it("builds none per dial lookup, even when it reads the param list again", () => {
    for (let i = 0; i < N; i++) {
      b.rig.run("paramIndexes = null; dialHasAutomation(2)");
      b.rig.run(`moveSlotDials(10, ${0.25 + i / 1000})`);
    }

    expect(b.live.sets).toHaveLength(2 + N);
    expectNoneBuilt();
  });

  it("builds none per question to the remote script", () => {
    for (let i = 0; i < N; i++) {
      b.rig.run(`setDials(${CHANGES})`);
      b.requests.at(-1)?.answer(200, '{"set":2,"skipped":0}');
    }

    expect(b.requests).toHaveLength(N);
    expect(b.requests.at(-1)?.body.device_path).toBe(b.live.devicePath);
    expectNoneBuilt();
  });
});

describe("wrapper.js own device id", () => {
  const ask = (rig: ReturnType<typeof loadWrapper>, deviceId: string): void => {
    rig.run(
      `request(1, ${JSON.stringify(JSON.stringify({ deviceId, op: "info" }))})`,
    );
  };

  // As when the script has just loaded.
  const loading = (): ReturnType<typeof loadWrapper> => {
    const rig = loadWrapper();

    rig.run(`
      liveReady = false;
      globalThis.replies = 0;
      reply = () => replies++;
    `);

    return rig;
  };

  it("keeps the id once read: a device keeps it when moved", () => {
    const rig = loadWrapper();

    rig.run("globalThis.replies = 0; reply = () => replies++");
    ask(rig, "1");
    rig.device.id = "9";
    ask(rig, "1");

    expect(rig.run("replies")).toBe(2);

    ask(rig, "9");

    expect(rig.run("replies")).toBe(2);
  });

  it("doesn't keep an id of 0, read before Live's API is up", () => {
    const rig = loading();

    rig.device.id = "0";
    ask(rig, "1");
    rig.device.id = "1";
    ask(rig, "1");

    expect(rig.run("replies")).toBe(1);
    expect(rig.run("ownId")).toBe("1");
  });

  it("keeps no object built before Live's API is up, and leaves none pointing", () => {
    const rig = loading();

    rig.device.id = "0";
    ask(rig, "2");
    ask(rig, "2");

    expect(rig.liveObjects.built).toBe(2);
    expect(rig.liveObjects.pointing()).toBe(0);
    expect(rig.run("probe")).toBeNull();
  });
});

describe("wrapper.js lookUp", () => {
  it("puts the probe back after a lookup made inside another's use", () => {
    const rig = loadWrapper();

    const path = rig.run(`
      lookUp("live_set", (song) => {
        lookUp("this_device", () => {});

        return song.path;
      })
    `);

    expect(path).toBe("live_set");
    expect(rig.liveObjects.built).toBe(1);
    expect(rig.liveObjects.pointing()).toBe(0);
  });
});
