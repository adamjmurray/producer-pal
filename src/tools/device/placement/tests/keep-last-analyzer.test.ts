// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { beforeEach, describe, expect, it } from "vitest";
import { registerMockObject } from "#src/test/mocks/mock-registry.ts";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import {
  installAnalyzers,
  registerChainWith,
} from "#src/tools/device/tests/helpers/keep-last-analyzer-fixtures.ts";
import { isAnalyzerItemName } from "../analyzer-device-name.ts";
import { askKeepLast, positionBeforeKeepLast } from "../keep-last-analyzer.ts";
import "#src/live-api-adapter/live-api-extensions.ts";

const track = (): LiveAPI => LiveAPI.from(String(livePath.track(0)));
const device = (id: string): LiveAPI => LiveAPI.from(id);

describe("positionBeforeKeepLast", () => {
  beforeEach(() => {
    registerChainWith(["plain-a", "analyzer", "plain-b"]);
  });

  it("puts an append before an analyzer whose Keep Last is on", () => {
    installAnalyzers({ analyzer: true });

    expect(positionBeforeKeepLast(track(), null)).toBe(1);
  });

  it("puts any index past the analyzer before it, and leaves the rest", () => {
    installAnalyzers({ analyzer: true });

    expect(positionBeforeKeepLast(track(), 3)).toBe(1);
    expect(positionBeforeKeepLast(track(), 2)).toBe(1);
    expect(positionBeforeKeepLast(track(), 1)).toBe(1);
    expect(positionBeforeKeepLast(track(), 0)).toBe(0);
  });

  it("leaves an append of a MIDI effect or instrument to Live", () => {
    const heard = installAnalyzers({ analyzer: true });

    for (const kind of ["midi-effect", "instrument"] as const) {
      expect(positionBeforeKeepLast(track(), null, { kind })).toBeNull();
    }

    expect(heard).toStrictEqual([]);
  });

  it("holds back an audio effect, an unknown kind and a named index", () => {
    installAnalyzers({ analyzer: true });

    expect(
      positionBeforeKeepLast(track(), null, { kind: "audio-effect" }),
    ).toBe(1);
    expect(positionBeforeKeepLast(track(), null, { kind: null })).toBe(1);
    expect(positionBeforeKeepLast(track(), 3, { kind: "midi-effect" })).toBe(1);
  });

  it("places as asked with Keep Last off", () => {
    installAnalyzers({ analyzer: false });

    expect(positionBeforeKeepLast(track(), null)).toBeNull();
    expect(positionBeforeKeepLast(track(), 3)).toBe(3);
  });

  it("places as asked beside an analyzer that doesn't answer", () => {
    installAnalyzers({ analyzer: null });

    expect(positionBeforeKeepLast(track(), null)).toBeNull();
  });

  it("asks nothing when the index can't be past an analyzer", () => {
    const heard = installAnalyzers({ analyzer: true });

    positionBeforeKeepLast(track(), 0);

    expect(heard).toStrictEqual([]);
  });

  it("asks only Max audio effects", () => {
    const heard = installAnalyzers({ analyzer: true });

    positionBeforeKeepLast(track(), null);

    expect(heard.map((request) => request.deviceId)).toStrictEqual([
      "analyzer",
    ]);
  });

  it("holds a device back from the first analyzer with Keep Last on", () => {
    registerChainWith(["analyzer-off", "analyzer-on", "analyzer-on-2"]);
    installAnalyzers({
      "analyzer-off": false,
      "analyzer-on": true,
      "analyzer-on-2": true,
    });

    expect(positionBeforeKeepLast(track(), null)).toBe(1);
  });

  it("lets an analyzer go last, since analyzers ignore each other", () => {
    installAnalyzers({ analyzer: true, "analyzer-2": true });
    registerChainWith(["analyzer", "plain-a", "analyzer-2"]);

    // Asked about itself, as when a move names it...
    expect(
      positionBeforeKeepLast(track(), null, { device: device("analyzer-2") }),
    ).toBeNull();
    // ...or told, as when a browser load names it before its script is up.
    expect(
      positionBeforeKeepLast(track(), null, { analyzer: true }),
    ).toBeNull();
  });

  it("doesn't count the device being moved within the chain", () => {
    installAnalyzers({ analyzer: true });
    registerChainWith(["plain-a", "analyzer"]);

    // Moving the analyzer itself: it is last wherever it goes, so it isn't
    // held back by itself.
    expect(
      positionBeforeKeepLast(track(), null, { device: device("analyzer") }),
    ).toBeNull();
    // A device moved from past the analyzer goes before it.
    registerChainWith(["analyzer", "plain-a"]);
    expect(
      positionBeforeKeepLast(track(), null, { device: device("plain-a") }),
    ).toBe(0);
  });

  it("doesn't count devices that leave in the same call", () => {
    installAnalyzers({ analyzer: true });

    expect(
      positionBeforeKeepLast(track(), null, { leaving: [device("analyzer")] }),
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
    registerChainWith(["plain-a", "analyzer"]);
  });

  it("reads the setting from an analyzer", () => {
    installAnalyzers({ analyzer: false });

    expect(askKeepLast(device("analyzer"))).toBe(false);
  });

  it("is null for a device that doesn't answer", () => {
    installAnalyzers({});

    expect(askKeepLast(device("analyzer"))).toBeNull();
  });

  it("doesn't ask a device that isn't a Max audio effect", () => {
    const heard = installAnalyzers({ "plain-a": true });

    expect(askKeepLast(device("plain-a"))).toBeNull();
    expect(heard).toStrictEqual([]);
  });
});

describe("isAnalyzerItemName", () => {
  it.each([
    "PPal Analyzer",
    "PPal Analyzer.amxd",
    "PPal Listener",
    "PPal Listener.amxd",
  ])("knows %s, under its current and old names", (name) => {
    expect(isAnalyzerItemName(name)).toBe(true);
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
    expect(isAnalyzerItemName(name)).toBe(false);
  });
});
