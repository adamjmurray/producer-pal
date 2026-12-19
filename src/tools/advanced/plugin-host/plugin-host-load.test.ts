// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { beforeEach, describe, expect, it, vi } from "vitest";
import { plugin_host_response } from "#src/live-api-adapter/live-api-adapter.ts";
import {
  installCapturingTask,
  latestWrapperRequest as sent,
} from "#src/live-api-adapter/protocols/tests/v8-protocol-test-helpers.ts";
import { registerMockObject } from "#src/test/mocks/mock-registry.ts";
import { pluginHost } from "./plugin-host.ts";

vi.mock(
  import("#src/live-api-adapter/protocols/node-request-v8-protocol.ts"),
  () => ({
    requestNode: vi.fn(),
    handleNodeResponse: vi.fn(),
  }),
);

const protocolMock =
  await import("#src/live-api-adapter/protocols/node-request-v8-protocol.ts");

const INSTRUMENT = 1;
const AUDIO_EFFECT = 2;

/**
 * Register the wrapper device and Live app.
 *
 * @param type - Live device type of the wrapper
 */
function useWrapper(type: number): void {
  registerMockObject("live_app", {
    path: "live_app",
    methods: { get_version_string: () => "12.4" },
  });
  registerMockObject("9", {
    path: "live_set tracks 0 devices 0",
    properties: { type },
  });
}

/**
 * Stub the library.resolvePlugin route.
 *
 * @param name - Plug-in name
 * @param category - Plug-in category
 * @param file - Bundle path
 * @param shared - Whether the bundle holds other plug-ins
 * @param format - The format the resolver picked
 * @param extra - Other fields the resolver answers with
 */
function resolvesTo(
  name: string,
  category: string,
  file: string,
  shared = true,
  format = "VST3",
  extra: Record<string, unknown> = {},
): void {
  const siblings = shared && format === "VST3" ? ["Serum 2"] : undefined;

  vi.mocked(protocolMock.requestNode).mockResolvedValue({
    success: true,
    result: {
      name,
      vendor: "Xfer Records",
      category,
      format,
      file,
      shared,
      ...(siblings && { siblings }),
      ...extra,
    },
  });
}

/**
 * Load a plug-in into device 9, check what the wrapper is sent, and let it
 * succeed.
 *
 * @param plugin - Plug-in name to load
 * @param payload - The payload the wrapper should receive
 */
async function expectLoadSends(
  plugin: string,
  payload: Record<string, unknown>,
): Promise<void> {
  const pending = pluginHost({ deviceId: "9", action: "load", plugin });

  await vi.waitFor(() => expect(globalThis.messnamed).toHaveBeenCalled());
  expect(sent().payload).toStrictEqual(payload);
  plugin_host_response(sent().requestId, '{"success":true}');
  await pending;
}

describe("ppal-plugin-host load", () => {
  beforeEach(() => {
    vi.mocked(protocolMock.requestNode).mockReset();
    vi.mocked(globalThis.messnamed).mockClear();
  });

  it("resolves the name, then tells the wrapper the bundle, plug-in and kind", async () => {
    useWrapper(AUDIO_EFFECT);
    resolvesTo(
      "Serum 2 FX",
      "audiofx",
      "/Library/Audio/Plug-Ins/VST3/Serum2.vst3",
    );

    const pending = pluginHost({
      deviceId: "9",
      action: "load",
      plugin: "serum 2 fx",
    });

    await vi.waitFor(() => expect(globalThis.messnamed).toHaveBeenCalled());
    expect(protocolMock.requestNode).toHaveBeenCalledWith(
      "library.resolvePlugin",
      { name: "serum 2 fx", liveVersion: "12.4" },
    );
    expect(sent().payload).toStrictEqual({
      deviceId: "9",
      op: "load",
      format: "VST3",
      file: "Serum2",
      path: "/Library/Audio/Plug-Ins/VST3/Serum2.vst3",
      sub: "Serum 2 FX",
      siblings: ["Serum 2"],
      name: "Serum 2 FX",
      synth: false,
    });
    plugin_host_response(
      sent().requestId,
      JSON.stringify({ success: true, plugin: "Serum 2 FX", numParams: 3 }),
    );

    await expect(pending).resolves.toStrictEqual({
      plugin: "Serum 2 FX",
      vendor: "Xfer Records",
      numParams: 3,
    });
  });

  it("marks an instrument as a synth and handles a Windows path", async () => {
    useWrapper(INSTRUMENT);
    resolvesTo(
      "Serum 2",
      "instrument",
      String.raw`C:\Program Files\Common Files\VST3\Serum2.vst3`,
    );

    const pending = pluginHost({
      deviceId: "9",
      action: "load",
      plugin: "Serum 2",
    });

    await vi.waitFor(() => expect(globalThis.messnamed).toHaveBeenCalled());
    expect(sent().payload).toStrictEqual(
      expect.objectContaining({ file: "Serum2", sub: "Serum 2", synth: true }),
    );
    plugin_host_response(sent().requestId, '{"success":true}');
    await pending;
  });

  it("sends the ids the resolver found for a bundle that holds several", async () => {
    useWrapper(AUDIO_EFFECT);
    resolvesTo(
      "Serum 2 FX",
      "audiofx",
      "/Library/Audio/Plug-Ins/VST3/Serum2.vst3",
      true,
      "VST3",
      { ids: [1, 2] },
    );

    await expectLoadSends("serum 2 fx", {
      deviceId: "9",
      op: "load",
      format: "VST3",
      file: "Serum2",
      path: "/Library/Audio/Plug-Ins/VST3/Serum2.vst3",
      sub: "Serum 2 FX",
      siblings: ["Serum 2"],
      ids: [1, 2],
      name: "Serum 2 FX",
      synth: false,
    });
  });

  it("sends no sub for a bundle that holds one plug-in", async () => {
    useWrapper(AUDIO_EFFECT);
    resolvesTo(
      "Pro-Q 4",
      "audiofx",
      "/Library/Audio/Plug-Ins/VST3/FabFilter Pro-Q 4.vst3",
      false,
    );

    await expectLoadSends("Pro-Q 4", {
      deviceId: "9",
      op: "load",
      format: "VST3",
      file: "FabFilter Pro-Q 4",
      path: "/Library/Audio/Plug-Ins/VST3/FabFilter Pro-Q 4.vst3",
      name: "Pro-Q 4",
      synth: false,
    });
  });

  it("loads an AU by its name, with no sub", async () => {
    useWrapper(AUDIO_EFFECT);
    resolvesTo(
      "AUDelay",
      "audiofx",
      "/System/Library/Components/CoreAudio.component",
      false,
      "AU",
    );

    await expectLoadSends("AUDelay", {
      deviceId: "9",
      op: "load",
      format: "AU",
      file: "AUDelay",
      name: "AUDelay",
      synth: false,
    });
  });

  it("loads a VST2 by its bundle name without .vst, as VST2", async () => {
    useWrapper(INSTRUMENT);
    resolvesTo(
      "Kaivo",
      "instrument",
      "/Library/Audio/Plug-Ins/VST/Kaivo.vst",
      false,
      "VST",
    );

    await expectLoadSends("Kaivo", {
      deviceId: "9",
      op: "load",
      format: "VST2",
      file: "Kaivo",
      path: "/Library/Audio/Plug-Ins/VST/Kaivo.vst",
      name: "Kaivo",
      synth: true,
    });
  });

  it("loads a Windows VST2 without .dll, and sends its path with / separators", async () => {
    useWrapper(INSTRUMENT);
    resolvesTo(
      "Aalto_x64",
      "instrument",
      "C:\\Program Files\\Common Files\\VST2\\Aalto_x64.dll",
      false,
      "VST",
    );

    await expectLoadSends("Aalto_x64", {
      deviceId: "9",
      op: "load",
      format: "VST2",
      file: "Aalto_x64",
      path: "C:/Program Files/Common Files/VST2/Aalto_x64.dll",
      name: "Aalto_x64",
      synth: true,
    });
  });

  it("passes the resolver's error through without messaging the wrapper", async () => {
    useWrapper(AUDIO_EFFECT);
    vi.mocked(protocolMock.requestNode).mockResolvedValue({
      success: false,
      error: 'No plug-in named "Nope"',
    });

    await expect(
      pluginHost({ deviceId: "9", action: "load", plugin: "Nope" }),
    ).rejects.toThrow('No plug-in named "Nope"');
    expect(globalThis.messnamed).not.toHaveBeenCalled();
  });

  it("refuses an instrument for an effect wrapper before loading", async () => {
    useWrapper(AUDIO_EFFECT);
    resolvesTo("Serum 2", "instrument", "/x/Serum2.vst3");

    await expect(
      pluginHost({ deviceId: "9", action: "load", plugin: "Serum 2" }),
    ).rejects.toThrow(
      '"Serum 2" is an instrument: load it into a PPal Plug-in Instrument wrapper, not device 9',
    );
    expect(globalThis.messnamed).not.toHaveBeenCalled();
  });

  it("refuses an effect for an instrument wrapper before loading", async () => {
    useWrapper(INSTRUMENT);
    resolvesTo("Pro-Q 4", "audiofx", "/x/Pro-Q 4.vst3");

    await expect(
      pluginHost({ deviceId: "9", action: "load", plugin: "Pro-Q 4" }),
    ).rejects.toThrow(
      "is an audio effect: load it into a PPal Plug-in Effect wrapper",
    );
    expect(globalThis.messnamed).not.toHaveBeenCalled();
  });

  it("refuses a device that doesn't exist", async () => {
    registerMockObject("live_app", {
      path: "live_app",
      methods: { get_version_string: () => "12.4" },
    });
    resolvesTo("Serum 2", "instrument", "/x/Serum2.vst3");

    await expect(
      pluginHost({ deviceId: "0", action: "load", plugin: "Serum 2" }),
    ).rejects.toThrow("no device with id 0");
    expect(globalThis.messnamed).not.toHaveBeenCalled();
  });

  it("uses a fallback message when the route fails without one", async () => {
    useWrapper(INSTRUMENT);
    vi.mocked(protocolMock.requestNode).mockResolvedValue({ success: false });

    await expect(
      pluginHost({ deviceId: "9", action: "load", plugin: "Serum 2" }),
    ).rejects.toThrow("could not look up the plug-in");
  });

  it("throws the wrapper's error when the load fails after resolving", async () => {
    useWrapper(INSTRUMENT);
    resolvesTo("Serum 2", "instrument", "/x/Serum2.vst3");

    const pending = pluginHost({
      deviceId: "9",
      action: "load",
      plugin: "Serum 2",
    });

    await vi.waitFor(() => expect(globalThis.messnamed).toHaveBeenCalled());
    plugin_host_response(
      sent().requestId,
      '{"success":false,"error":"loaded AU instead"}',
    );

    await expect(pending).rejects.toThrow("loaded AU instead");
  });

  it("throws when the wrapper never answers the load", async () => {
    useWrapper(INSTRUMENT);
    resolvesTo("Serum 2", "instrument", "/x/Serum2.vst3");

    const callbacks: Array<() => void> = [];
    const restore = installCapturingTask(callbacks);

    try {
      const pending = pluginHost({
        deviceId: "9",
        action: "load",
        plugin: "Serum 2",
      });

      await vi.waitFor(() => expect(globalThis.messnamed).toHaveBeenCalled());
      callbacks.at(-1)?.();

      await expect(pending).rejects.toThrow(
        "No plug-in host answered for device id 9",
      );
    } finally {
      restore();
    }
  });
});
