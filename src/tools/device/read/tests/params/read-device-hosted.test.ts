// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { beforeEach, describe, expect, it, vi } from "vitest";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import { clearMockRegistry } from "#src/test/mocks/mock-registry.ts";
import {
  type WrapperMessage,
  infoReply,
  installWrapper,
  registerWrapperDevice,
} from "#src/tools/device/tests/helpers/plugin-host-wrapper-fixtures.ts";
import {
  NO_PLUGIN_LOADED,
  PLUGIN_NOT_LOADED,
} from "#src/tools/shared/device/helpers/params/hosted-plugin-reading.ts";
import { readOneDevice } from "../../read-device.ts";

type Reply = WrapperMessage;

/**
 * Register a Max audio effect at t0/d0.
 * @param name - What the device is called
 * @param className - Live's class for the device
 */
function registerMaxDevice(
  name = "PPal Plug-in Effect",
  className = "MxDeviceAudioEffect",
): void {
  registerWrapperDevice({
    path: String(livePath.track(0).device(0)),
    name,
    className,
  });
}

const info = infoReply;

const paramsOf = (count: number, total = count): Reply => ({
  success: true,
  total,
  params: Array.from({ length: count }, (_, i) => ({
    index: i + 56,
    name: `Param ${i}`,
    value: 0.5,
    display: ` ${i} dB`,
  })),
});

describe("readOneDevice on a plug-in host wrapper", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(globalThis.messnamed).mockReset();
    clearMockRegistry();
  });

  it("reads as the plug-in it hosts, marked hosted", () => {
    registerMaxDevice();
    installWrapper({ info: () => info("Serum 2") });

    expect(readOneDevice({ path: "t0/d0" })).toStrictEqual({
      id: "device-123",
      path: "t0/d0",
      type: "audio-effect: Serum 2",
      hosted: true,
    });
  });

  it("gives the plug-in's format on a plain read, with no extra request", () => {
    registerMaxDevice();
    const heard = installWrapper({
      info: () => ({ ...info("Serum 2"), loaded: "C74_VST3:/Serum2 1234567" }),
    });

    expect(readOneDevice({ path: "t0/d0" })).toStrictEqual({
      id: "device-123",
      path: "t0/d0",
      type: "audio-effect: Serum 2",
      hosted: true,
      format: "VST3",
    });
    expect(
      heard.map((request) => request.op),
      "the format comes with `info`",
    ).toStrictEqual(["info", "params"]);
  });

  it("gives the plug-in's param count on a plain read", () => {
    registerMaxDevice();
    const heard = installWrapper({
      info: () => info("Serum 2"),
      params: () => paramsOf(0, 543),
    });

    expect(readOneDevice({ path: "t0/d0" })).toStrictEqual({
      id: "device-123",
      path: "t0/d0",
      type: "audio-effect: Serum 2",
      hosted: true,
      paramCount: 543,
    });
    expect(heard.find((request) => request.op === "params")).toStrictEqual({
      deviceId: "device-123",
      op: "params",
      limit: 0,
    });
  });

  it("leaves paramCount out when the wrapper can't count", () => {
    registerMaxDevice();
    installWrapper({
      info: () => info("Serum 2"),
      params: () => ({ success: false, error: "boom" }),
    });

    expect(readOneDevice({ path: "t0/d0" }).paramCount).toBeUndefined();
  });

  it.each([
    ["no plug-in loaded", info(null)],
    ["the plug-in not installed", infoReply(null, "Enstriate")],
    ["the plug-in still loading", infoReply(null, "Enstriate", true)],
  ])("asks for no count with %s", (_, reply) => {
    registerMaxDevice();
    const heard = installWrapper({
      info: () => reply,
      params: () => paramsOf(0, 543),
    });

    expect(readOneDevice({ path: "t0/d0" }).paramCount).toBeUndefined();
    expect(heard.some((request) => request.op === "params")).toBe(false);
  });

  it("keeps a name the user gave the wrapper", () => {
    registerMaxDevice("My Lead");
    installWrapper({ info: () => info("Serum 2") });

    expect(readOneDevice({ path: "t0/d0" }).name).toBe("My Lead");
  });

  it("names the plug-in by its file after a Set reload", () => {
    registerMaxDevice();
    installWrapper({ info: () => info("C74_VST3:/Serum2 1234567") });

    expect(readOneDevice({ path: "t0/d0" }).type).toBe("audio-effect: Serum2");
  });

  it("says a bare wrapper has no plug-in loaded, and lists no params", () => {
    registerMaxDevice();
    const heard = installWrapper({ info: () => info(null) });

    expect(readOneDevice({ path: "t0/d0", include: ["params"] })).toStrictEqual(
      {
        id: "device-123",
        path: "t0/d0",
        type: "audio-effect: Max Audio Effect",
        hosted: true,
        detail: NO_PLUGIN_LOADED,
      },
    );
    expect(heard.some((request) => request.op === "params")).toBe(false);
  });

  it("reads a wrapper whose plug-in is missing as that plug-in, and says so", () => {
    registerMaxDevice("Enstriate");
    installWrapper({ info: () => infoReply(null, "Enstriate") });

    expect(readOneDevice({ path: "t0/d0", include: ["params"] })).toStrictEqual(
      {
        id: "device-123",
        path: "t0/d0",
        type: "audio-effect: Enstriate",
        hosted: true,
        detail: PLUGIN_NOT_LOADED,
      },
    );
  });

  it("says a saved plug-in is still loading while the wrapper brings it back", () => {
    registerMaxDevice("Enstriate");
    installWrapper({ info: () => infoReply(null, "Enstriate", true) });

    expect(readOneDevice({ path: "t0/d0", include: ["params"] })).toStrictEqual(
      {
        id: "device-123",
        path: "t0/d0",
        type: "audio-effect: Enstriate",
        hosted: true,
        detail: "plug-in still loading; try again in a moment",
      },
    );
  });

  it("reads a Max device nobody answers for as a plain device", () => {
    registerMaxDevice("Some Max Device");
    installWrapper({});

    expect(readOneDevice({ path: "t0/d0" })).toStrictEqual({
      id: "device-123",
      path: "t0/d0",
      type: "audio-effect: Max Audio Effect",
      name: "Some Max Device",
    });
  });

  it("does not ask a device that isn't a Max audio effect or instrument", () => {
    registerMaxDevice("PPal Plug-in Effect", "MidiScale");
    const heard = installWrapper({ info: () => info("Serum 2") });

    expect(readOneDevice({ path: "t0/d0" }).hosted).toBeUndefined();
    expect(heard).toStrictEqual([]);
  });

  it("lists the plug-in's params with h ids", () => {
    registerMaxDevice();
    const heard = installWrapper({
      info: () => info("Serum 2"),
      params: () => paramsOf(2),
    });

    const result = readOneDevice({ path: "t0/d0", include: ["params"] });

    expect(result.parameters).toStrictEqual([
      { id: "h56", name: "Param 0" },
      { id: "h57", name: "Param 1" },
    ]);
    expect(heard.find((request) => request.op === "params")).toStrictEqual({
      deviceId: "device-123",
      op: "params",
      limit: 200,
    });
    // Given even though the list fits on one page.
    expect(result.paramCount).toBe(2);
    expect(heard.filter((request) => request.op === "params")).toHaveLength(1);
  });

  it("gives values as the plug-in displays them", () => {
    registerMaxDevice();
    installWrapper({
      info: () => info("Serum 2"),
      params: () => paramsOf(2),
    });

    const result = readOneDevice({ path: "t0/d0", include: ["param-values"] });

    expect(result.parameters).toStrictEqual([
      { id: "h56", name: "Param 0", value: "0 dB" },
      { id: "h57", name: "Param 1", value: "1 dB" },
    ]);
  });

  it("leaves out a value the plug-in doesn't display", () => {
    registerMaxDevice();
    installWrapper({
      info: () => info("Serum 2"),
      params: () => ({
        success: true,
        total: 1,
        params: [{ index: 3, name: "Cut", value: 0.5 }],
      }),
    });

    const result = readOneDevice({ path: "t0/d0", include: ["param-values"] });

    expect(result.parameters).toStrictEqual([{ id: "h3", name: "Cut" }]);
  });

  it("passes a trimmed paramSearch to the plug-in, which implies params", () => {
    registerMaxDevice();
    const heard = installWrapper({
      info: () => info("Serum 2"),
      params: () => paramsOf(1),
    });

    const result = readOneDevice({ path: "t0/d0", paramSearch: "  cut " });

    expect(heard.find((request) => request.op === "params")).toStrictEqual({
      deviceId: "device-123",
      op: "params",
      search: "cut",
      limit: 200,
    });
    // A search's one-page total is a match count, so it isn't given.
    expect(result.paramCount).toBeUndefined();
  });

  it("caps a long list and says how many there are", () => {
    registerMaxDevice();
    installWrapper({
      info: () => info("Serum 2"),
      params: () => paramsOf(200, 543),
    });

    const result = readOneDevice({ path: "t0/d0", include: ["params"] });

    expect(result.parameters).toHaveLength(200);
    expect(result.paramCount).toBe(543);
    expect(result.detail).toBe(
      "listing params 1-200 of 543; pass paramOffset: 200 for more, or narrow with paramSearch",
    );
  });

  it("asks the plug-in for the page at paramOffset, with any search, and names the next", () => {
    registerMaxDevice();
    const heard = installWrapper({
      info: () => info("Serum 2"),
      params: () => paramsOf(200, 706),
    });

    const result = readOneDevice({
      path: "t0/d0",
      paramSearch: "osc",
      paramOffset: 200,
    });

    expect(heard.find((request) => request.op === "params")).toStrictEqual({
      deviceId: "device-123",
      op: "params",
      search: "osc",
      offset: 200,
      limit: 200,
    });
    expect(result.paramCount).toBe(706);
    expect(result.detail).toBe(
      "listing params 201-400 of 706; pass paramOffset: 400 for more, or narrow with paramSearch",
    );
  });

  it("says a plug-in's last page has no more", () => {
    registerMaxDevice();
    installWrapper({
      info: () => info("Serum 2"),
      params: () => paramsOf(106, 706),
    });

    const result = readOneDevice({ path: "t0/d0", paramOffset: 600 });

    expect(result.parameters).toHaveLength(106);
    expect(result.paramCount).toBe(706);
    expect(result.detail).toBe("listing params 601-706 of 706");
  });

  it("says when the offset is past a plug-in's last param", () => {
    registerMaxDevice();
    installWrapper({
      info: () => info("Serum 2"),
      params: () => paramsOf(0, 706),
    });

    const result = readOneDevice({ path: "t0/d0", paramOffset: 800 });

    expect(result.parameters).toStrictEqual([]);
    expect(result.paramCount).toBe(706);
    expect(result.detail).toBe("paramOffset 800 is past the last param (706)");
  });

  it("says when the plug-in's params can't be read", () => {
    registerMaxDevice();
    installWrapper({
      info: () => info("Serum 2"),
      params: () => ({ success: false, error: "boom" }),
    });

    const result = readOneDevice({ path: "t0/d0", include: ["params"] });

    expect(result.parameters).toStrictEqual([]);
    expect(result.detail).toBe("the plug-in's params could not be read");
  });

  it("lists no params when the plug-in sends none", () => {
    registerMaxDevice();
    installWrapper({
      info: () => info("Serum 2"),
      params: () => ({ success: true }),
    });

    const result = readOneDevice({ path: "t0/d0", include: ["params"] });

    expect(result.parameters).toStrictEqual([]);
  });
});
