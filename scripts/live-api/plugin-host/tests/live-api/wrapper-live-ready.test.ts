// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { beforeEach, describe, expect, it } from "vitest";
import { type Rig, loadWrapper } from "../wrapper-test-helpers.ts";

// A LiveAPI call made before Live's API is up reads as nothing, and an observer
// made then never fires (seen in Live). The wrapper waits for live.thisdevice.
describe("wrapper waiting for Live's API", () => {
  let rig: Rig;

  // As when the script has just loaded.
  beforeEach(() => {
    rig = loadWrapper();
    rig.run(`
      liveReady = false;
      adopted = false;
      globalThis.scheduled = [];
      globalThis.replies = [];
      initTask.schedule = (ms) => scheduled.push(["initTask", ms]);
      liveReadyCheck.schedule = (ms) => scheduled.push(["liveReadyCheck", ms]);
      reply = (id, payload) => replies.push(payload);
    `);
  });

  // Through JSON: an array made in the wrapper's context never equals ours.
  const read = (name: string): unknown =>
    JSON.parse(String(rig.run(`JSON.stringify(${name})`)));

  it("observes nothing until the device says it has loaded", () => {
    expect(rig.observers).toHaveLength(0);

    rig.run("liveready()");

    expect(rig.observers.map((o) => [o.path, o.api.property])).toStrictEqual([
      ["live_set", "is_playing"],
      ["this_device", "name"],
    ]);
  });

  it("adopts the Set's state 1.5 s after the device has loaded", () => {
    rig.run("liveready()");

    expect(read("scheduled")).toStrictEqual([["initTask", 1500]]);
  });

  it("doesn't schedule adoption again once it has run", () => {
    rig.run("adopted = true; liveready()");

    expect(read("scheduled")).toStrictEqual([]);
  });

  it("starts once, however often it is told", () => {
    rig.run("liveready(); liveready()");

    expect(rig.observers).toHaveLength(2);
    expect(read("scheduled")).toStrictEqual([["initTask", 1500]]);
  });

  // Seen in Live: a new wrapper's load request arrives before the bang.
  it("starts on a request addressed to it, which says the API is up", () => {
    rig.run('request(1, JSON.stringify({ deviceId: "1", op: "info" }))');

    expect(read("replies")).toHaveLength(1);
    expect(rig.run("liveReady")).toBe(true);
    expect(rig.observers).toHaveLength(2);
  });

  it("doesn't start on a request for another device", () => {
    rig.run('request(1, JSON.stringify({ deviceId: "2", op: "info" }))');

    expect(read("replies")).toStrictEqual([]);
    expect(rig.run("liveReady")).toBe(false);
  });

  it("shows the name row while the device's name can't be read yet", () => {
    rig.run('showName("Plug")');

    expect(rig.nameRow).toStrictEqual({ text: "Plug", hidden: 0 });
  });

  describe("when the device never says so", () => {
    it("starts by itself once Live's API answers", () => {
      rig.run("liveReadyCheck.fn()");

      expect(rig.run("liveReady")).toBe(true);
      expect(rig.observers).toHaveLength(2);
    });

    it("looks again a second later while the API doesn't answer", () => {
      rig.run("liveApiUp = () => false; liveReadyCheck.fn()");

      expect(rig.run("liveReady")).toBe(false);
      expect(read("scheduled")).toStrictEqual([["liveReadyCheck", 1000]]);
    });

    it("does nothing when the device already has", () => {
      rig.run("liveready(); scheduled.length = 0; liveReadyCheck.fn()");

      expect(read("scheduled")).toStrictEqual([]);
      expect(rig.observers).toHaveLength(2);
    });

    it("reads Live's API as down when asking it throws", () => {
      rig.run("LiveAPI = function () { throw new Error('down'); }");

      expect(rig.run("liveApiUp()")).toBe(false);
    });
  });
});
