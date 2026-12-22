// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// What a wrapper's replies say about the plug-in it hosts, and what is read
// from them when they are odd.

import "#src/live-api-adapter/live-api-extensions.ts";

import { beforeEach, describe, expect, it } from "vitest";
import {
  infoReply,
  installWrapper,
  registerWrapperDevice,
} from "#src/tools/device/tests/helpers/plugin-host-wrapper-fixtures.ts";
import { clearMockRegistry } from "#src/test/mocks/mock-registry.ts";
import {
  countHostedParams,
  hostedPluginFromInfo,
  parseHostedParamId,
  readHostedParams,
} from "../hosted-plugin-reading.ts";

describe("hostedPluginFromInfo", () => {
  it("is null when no wrapper answers", () => {
    installWrapper({});

    expect(hostedPluginFromInfo("9")).toBeNull();
  });

  it("names a loaded plug-in and ignores a saved name it no longer needs", () => {
    installWrapper({
      info: () => ({ ...infoReply("Serum", "Old Synth", true) }),
    });

    expect(hostedPluginFromInfo("9")).toStrictEqual({
      label: "Serum",
      missing: null,
    });
  });

  it("names the saved plug-in of a wrapper that has none loaded, and that it is loading", () => {
    installWrapper({ info: () => infoReply(null, "Old Synth", true) });

    expect(hostedPluginFromInfo("9")).toStrictEqual({
      label: null,
      missing: "Old Synth",
      loading: true,
    });
  });

  it.each([
    ["no saved name", {}],
    ["an empty saved name", { missing: "" }],
    ["a saved name that is no text", { missing: 5 }],
  ])("has no saved name for %s", (_, extra) => {
    installWrapper({ info: () => ({ success: true, plugin: null, ...extra }) });

    expect(hostedPluginFromInfo("9")).toStrictEqual({
      label: null,
      missing: null,
    });
  });

  it.each([
    ["an empty name", ""],
    ["a name that is no text", 5],
  ])("has no plug-in for %s", (_, plugin) => {
    installWrapper({
      info: () => ({ success: true, plugin, missing: "Old Synth" }),
    });

    expect(hostedPluginFromInfo("9")).toStrictEqual({
      label: null,
      missing: "Old Synth",
    });
  });

  it.each([
    [
      "a name that came back as a file",
      "C74_VST3:/Serum 2 Pro 123456",
      "Serum 2 Pro",
    ],
    ["a file name in any case", "c74_au:/Pigments 7", "Pigments"],
    [
      "a name that only mentions a file",
      "My C74_VST3:/Serum 7",
      "My C74_VST3:/Serum 7",
    ],
    [
      "a file name that runs over a line",
      "C74_VST3:/Serum\n7",
      "C74_VST3:/Serum\n7",
    ],
  ])("reads %s", (_, plugin, label) => {
    installWrapper({ info: () => ({ success: true, plugin }) });

    expect(hostedPluginFromInfo("9")?.label).toBe(label);
  });
});

describe("hostedPluginFromInfo — the plug-in's format", () => {
  it.each([
    ["a VST3", "C74_VST3:/Serum2 -125317540", "VST3"],
    ["a file without its id yet", "C74_VST3:/Serum2", "VST3"],
    ["an AU", "C74_AU:/Serum 2 FX 7", "AU"],
    ["a VST2, as list-plugins names it", "C74_VST:/Kaivo 7", "VST"],
    ["a VST3 loaded by path", "Pianoteq 9.vst3", "VST3"],
    ["a VST3 loaded by path and id", "Serum2.vst3 -472297922", "VST3"],
    ["a macOS VST2 loaded by path", "Kaivo.vst", "VST"],
    ["a Windows VST2 loaded by path", "Aalto_x64.dll", "VST"],
    ["a prefix over a name like a file", "C74_AU:/Odd.vst3", "AU"],
  ])("tells %s", (_, loaded, format) => {
    installWrapper({ info: () => ({ ...infoReply("Synth"), loaded }) });

    expect(hostedPluginFromInfo("9")).toStrictEqual({
      label: "Synth",
      format,
      missing: null,
    });
  });

  it.each([
    ["a wrapper that doesn't say what it loaded", undefined],
    ["nothing readable", 5],
    ["a prefix it doesn't know", "C74_CLAP:/Synth 7"],
    ["a bare name", "Synth"],
  ])("leaves the format out for %s", (_, loaded) => {
    installWrapper({ info: () => ({ ...infoReply("Synth"), loaded }) });

    expect(hostedPluginFromInfo("9")).toStrictEqual({
      label: "Synth",
      missing: null,
    });
  });
});

describe("parseHostedParamId", () => {
  it.each([
    ["h5", 5],
    ["H12", 12],
    [" h5 ", 5],
    ["xh5", null],
    ["h5x", null],
    ["h", null],
  ])("reads %j as %j", (id, expected) => {
    expect(parseHostedParamId(id)).toBe(expected);
  });
});

describe("readHostedParams", () => {
  beforeEach(() => {
    clearMockRegistry();
  });

  it("is null when no wrapper answers", () => {
    const device = registerWrapperDevice({
      path: "live_set tracks 0 devices 0",
    });

    installWrapper({});

    expect(readHostedParams(LiveAPI.from(`id ${device.id}`), false)).toBeNull();
  });
});

describe("countHostedParams", () => {
  it("counts what the wrapper lists", () => {
    installWrapper({ params: () => ({ success: true, total: 12 }) });

    expect(countHostedParams("9")).toBe(12);
  });

  it.each([
    ["no total", { success: true }],
    ["a total that is text", { success: true, total: "12" }],
    ["a refusal", { success: false, total: 12 }],
  ])("is null for %s", (_, reply) => {
    installWrapper({ params: () => reply });

    expect(countHostedParams("9")).toBeNull();
  });
});
