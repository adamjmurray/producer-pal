// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { beforeEach, describe, expect, it } from "vitest";
import { registerMockObject } from "#src/test/mocks/mock-registry.ts";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import {
  installListeners,
  registerChainWith,
} from "#src/tools/device/tests/helpers/keep-last-listener-fixtures.ts";
import {
  askKeepLast,
  isListenerItem,
  positionBeforeKeepLast,
} from "../keep-last-listener.ts";
import "#src/live-api-adapter/live-api-extensions.ts";

const track = (): LiveAPI => LiveAPI.from(String(livePath.track(0)));
const device = (id: string): LiveAPI => LiveAPI.from(id);

describe("positionBeforeKeepLast", () => {
  beforeEach(() => {
    registerChainWith(["plain-a", "listener", "plain-b"]);
  });

  it("puts an append before a listener whose Keep Last is on", () => {
    installListeners({ listener: true });

    expect(positionBeforeKeepLast(track(), null)).toBe(1);
  });

  it("puts any index past the listener before it, and leaves the rest", () => {
    installListeners({ listener: true });

    expect(positionBeforeKeepLast(track(), 3)).toBe(1);
    expect(positionBeforeKeepLast(track(), 2)).toBe(1);
    expect(positionBeforeKeepLast(track(), 1)).toBe(1);
    expect(positionBeforeKeepLast(track(), 0)).toBe(0);
  });

  it("leaves an append of a MIDI effect or instrument to Live", () => {
    const heard = installListeners({ listener: true });

    for (const kind of ["midi-effect", "instrument"] as const) {
      expect(positionBeforeKeepLast(track(), null, { kind })).toBeNull();
    }

    expect(heard).toStrictEqual([]);
  });

  it("holds back an audio effect, an unknown kind and a named index", () => {
    installListeners({ listener: true });

    expect(
      positionBeforeKeepLast(track(), null, { kind: "audio-effect" }),
    ).toBe(1);
    expect(positionBeforeKeepLast(track(), null, { kind: null })).toBe(1);
    expect(positionBeforeKeepLast(track(), 3, { kind: "midi-effect" })).toBe(1);
  });

  it("places as asked with Keep Last off", () => {
    installListeners({ listener: false });

    expect(positionBeforeKeepLast(track(), null)).toBeNull();
    expect(positionBeforeKeepLast(track(), 3)).toBe(3);
  });

  it("places as asked beside a listener that doesn't answer", () => {
    installListeners({ listener: null });

    expect(positionBeforeKeepLast(track(), null)).toBeNull();
  });

  it("asks nothing when the index can't be past a listener", () => {
    const heard = installListeners({ listener: true });

    positionBeforeKeepLast(track(), 0);

    expect(heard).toStrictEqual([]);
  });

  it("asks only Max audio effects", () => {
    const heard = installListeners({ listener: true });

    positionBeforeKeepLast(track(), null);

    expect(heard.map((request) => request.deviceId)).toStrictEqual([
      "listener",
    ]);
  });

  it("holds a device back from the first listener with Keep Last on", () => {
    registerChainWith(["listener-off", "listener-on", "listener-on-2"]);
    installListeners({
      "listener-off": false,
      "listener-on": true,
      "listener-on-2": true,
    });

    expect(positionBeforeKeepLast(track(), null)).toBe(1);
  });

  it("lets a listener go last, since listeners ignore each other", () => {
    installListeners({ listener: true, "listener-2": true });
    registerChainWith(["listener", "plain-a", "listener-2"]);

    // Asked about itself, as when a move names it...
    expect(
      positionBeforeKeepLast(track(), null, { device: device("listener-2") }),
    ).toBeNull();
    // ...or told, as when a browser load names it before its script is up.
    expect(
      positionBeforeKeepLast(track(), null, { listener: true }),
    ).toBeNull();
  });

  it("doesn't count the device being moved within the chain", () => {
    installListeners({ listener: true });
    registerChainWith(["plain-a", "listener"]);

    // Moving the listener itself: it is last wherever it goes, so it isn't
    // held back by itself.
    expect(
      positionBeforeKeepLast(track(), null, { device: device("listener") }),
    ).toBeNull();
    // A device moved from past the listener goes before it.
    registerChainWith(["listener", "plain-a"]);
    expect(
      positionBeforeKeepLast(track(), null, { device: device("plain-a") }),
    ).toBe(0);
  });

  it("doesn't count devices that leave in the same call", () => {
    installListeners({ listener: true });

    expect(
      positionBeforeKeepLast(track(), null, { leaving: [device("listener")] }),
    ).toBeNull();
  });

  it("does nothing on an empty chain", () => {
    registerMockObject("track-0", {
      path: livePath.track(0),
      properties: { devices: [] },
    });

    expect(positionBeforeKeepLast(track(), null)).toBeNull();
    expect(positionBeforeKeepLast(track(), 0)).toBe(0);
  });
});

describe("askKeepLast", () => {
  beforeEach(() => {
    registerChainWith(["plain-a", "listener"]);
  });

  it("reads the setting from a listener", () => {
    installListeners({ listener: false });

    expect(askKeepLast(device("listener"))).toBe(false);
  });

  it("is null for a device that doesn't answer", () => {
    installListeners({});

    expect(askKeepLast(device("listener"))).toBeNull();
  });

  it("doesn't ask a device that isn't a Max audio effect", () => {
    const heard = installListeners({ "plain-a": true });

    expect(askKeepLast(device("plain-a"))).toBeNull();
    expect(heard).toStrictEqual([]);
  });
});

describe("isListenerItem", () => {
  it.each([
    "PPal Analyzer",
    "PPal Analyzer.amxd",
    "PPal Listener",
    "PPal Listener.amxd",
  ])("knows %s, under its current and old names", (name) => {
    expect(isListenerItem(name)).toBe(true);
  });

  it.each([
    "Utility",
    "PPal Analyzer 2",
    "My PPal Analyzer",
    "Analyzer",
    "PPalAnalyzer",
    "PPal Analyzer.adg",
    "PPal MPE Adapter.amxd",
  ])("doesn't take %s for it", (name) => {
    expect(isListenerItem(name)).toBe(false);
  });
});
