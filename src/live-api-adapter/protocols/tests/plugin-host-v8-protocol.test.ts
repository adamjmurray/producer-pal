// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as maxConsole from "#src/shared/max/v8-max-console.ts";
import { MAX_SINGLE_MESSAGE_BYTES } from "#src/shared/mcp-responses.ts";
import {
  mcp_request,
  plugin_host_response,
} from "#src/live-api-adapter/live-api-adapter.ts";
import {
  askAnalyzerStatus,
  probePluginHost,
  requestPluginHost,
  setBlockedPluginParams,
  unsavedPluginState,
} from "../plugin-host-v8-protocol.ts";
import {
  installCapturingTask,
  installTrackingTask,
} from "#src/live-api-adapter/protocols/tests/v8-protocol-test-helpers.ts";

/**
 * Read the most recent message sent on the plug-in host bus.
 *
 * @returns The bus name, request id and parsed payload
 */
function latestBusMessage(): {
  bus: string;
  message: string;
  requestId: string;
  payload: Record<string, unknown>;
} {
  const call = vi.mocked(globalThis.messnamed).mock.calls.at(-1) as string[];

  return {
    bus: call[0] as string,
    message: call[1] as string,
    requestId: call[2] as string,
    payload: JSON.parse(call[3] as string) as Record<string, unknown>,
  };
}

describe("plugin-host-v8-protocol", () => {
  it("transmits over messnamed, not an outlet", () => {
    vi.mocked(globalThis.outlet).mockClear();
    void requestPluginHost("42", "load", { plugin: "Serum2" });

    const { bus, message, requestId, payload } = latestBusMessage();

    expect(bus).toBe("ppal-plugin-host-req");
    expect(message).toBe("request");
    expect(requestId).toMatch(/^plugin-host-\d+$/);
    expect(payload).toStrictEqual({
      deviceId: "42",
      op: "load",
      plugin: "Serum2",
    });
    expect(globalThis.outlet).not.toHaveBeenCalled();
  });

  it("names the blocked params only in ops that search for a value", () => {
    setBlockedPluginParams(["preset"]);

    try {
      void requestPluginHost("42", "write", { params: [] });
      expect(latestBusMessage().payload.blocked).toStrictEqual(["preset"]);

      probePluginHost("42", "find", { index: 1 });
      expect(latestBusMessage().payload.blocked).toStrictEqual(["preset"]);

      probePluginHost("42", "info");
      expect(latestBusMessage().payload).not.toHaveProperty("blocked");
    } finally {
      setBlockedPluginParams(undefined);
    }

    void requestPluginHost("42", "write", { params: [] });
    expect(latestBusMessage().payload).not.toHaveProperty("blocked");
  });

  it("takes the blocked params from the request's context", async () => {
    const context = { blockedPluginParams: ["macro"] };

    await mcp_request("r1", "no-such-tool", "{}", JSON.stringify(context));

    try {
      probePluginHost("42", "find", { index: 1 });
      expect(latestBusMessage().payload.blocked).toStrictEqual(["macro"]);
    } finally {
      setBlockedPluginParams(undefined);
    }
  });

  it("resolves with the wrapper's reply", async () => {
    const pending = requestPluginHost("42", "info");

    plugin_host_response(
      latestBusMessage().requestId,
      JSON.stringify({ success: true, plugin: "Serum2", numParams: 3 }),
    );

    await expect(pending).resolves.toStrictEqual({
      success: true,
      plugin: "Serum2",
      numParams: 3,
    });
  });

  it("times out fast, naming the device id", async () => {
    const callbacks: Array<() => void> = [];
    const restore = installCapturingTask(callbacks);

    try {
      const pending = requestPluginHost("77", "params");

      callbacks.at(-1)?.();

      const result = await pending;

      expect(result.success).toBe(false);
      expect(result.error).toContain("No plug-in host answered");
      expect(result.error).toContain("device id 77");
      expect(result.error).toContain("3000ms");
      expect(result.error).toContain(
        "Check the device id and that the wrapper device is loaded.",
      );
    } finally {
      restore();
    }
  });

  it("waits longer for load and write than for the quick ops", () => {
    const schedules: number[] = [];
    const restore = installTrackingTask(schedules);

    try {
      void requestPluginHost("1", "info");
      void requestPluginHost("1", "set", { params: [] });
      void requestPluginHost("1", "load", { plugin: "Big" });
      void requestPluginHost("1", "write", { params: [] });

      expect(schedules).toStrictEqual([3000, 3000, 20_000, 20_000]);
    } finally {
      restore();
    }
  });

  it("never waits longer than the caller allows", () => {
    const schedules: number[] = [];
    const restore = installTrackingTask(schedules);

    try {
      void requestPluginHost("1", "write", { params: [] }, 5000);
      void requestPluginHost("1", "info", {}, 9000);

      expect(schedules).toStrictEqual([5000, 3000]);
    } finally {
      restore();
    }
  });

  describe("preset state transfers", () => {
    const released = vi.fn();

    beforeEach(() => {
      vi.stubGlobal(
        "Dict",
        class {
          name = "transfer";
          freepeer = released;
          stringify = () => "{}";
        },
      );
    });

    afterEach(() => {
      vi.unstubAllGlobals();
    });

    it("releases the dictionary after a timeout", async () => {
      const callbacks: Array<() => void> = [];
      const restore = installCapturingTask(callbacks);

      try {
        const pending = requestPluginHost("42", "preset_snapshot");

        expect(released).not.toHaveBeenCalled();
        callbacks.at(-1)?.();
        await expect(pending).resolves.toMatchObject({
          success: false,
          error: expect.stringContaining("No plug-in host answered"),
        });
        expect(released).toHaveBeenCalledOnce();
      } finally {
        restore();
      }
    });

    it("does not send a restore without state", async () => {
      const result = await requestPluginHost("42", "preset_restore");

      expect(result.success).toBe(false);
      expect(globalThis.messnamed).not.toHaveBeenCalled();
      expect(released).toHaveBeenCalledOnce();
    });

    it("refuses a snapshot reply with no shared state", async () => {
      const pending = requestPluginHost("42", "preset_snapshot");

      plugin_host_response(latestBusMessage().requestId, '{"success":true}');
      await expect(pending).resolves.toMatchObject({ success: false });
      expect(released).toHaveBeenCalledOnce();
    });

    it("releases the dictionary on send failures", async () => {
      vi.mocked(globalThis.messnamed).mockImplementationOnce(() => {
        throw new Error("failed");
      });

      const result = await requestPluginHost("42", "preset_snapshot");

      expect(result.success).toBe(false);
      expect(released).toHaveBeenCalledOnce();
    });
  });

  describe("a request too large for one Max message", () => {
    const big = { text: "é".repeat(MAX_SINGLE_MESSAGE_BYTES / 2) };

    it("is refused, not sent, and says so", async () => {
      vi.mocked(globalThis.messnamed).mockClear();
      const schedules: number[] = [];
      const restore = installTrackingTask(schedules);

      try {
        const result = await requestPluginHost("42", "write", big);

        expect(result).toStrictEqual({
          success: false,
          error: expect.stringMatching(
            /^device id 42 \(write\) too large .*Nothing was sent\. Send less in one call\.$/,
          ),
          tooLarge: true,
        });
        expect(globalThis.messnamed).not.toHaveBeenCalled();
        expect(schedules).toStrictEqual([]);
      } finally {
        restore();
      }
    });

    it("is measured in bytes, not characters", async () => {
      // Half the cap in two-byte characters is over it once encoded.
      expect(big.text.length).toBeLessThan(MAX_SINGLE_MESSAGE_BYTES);
      const result = await requestPluginHost("42", "set", big);

      expect(result.tooLarge).toBe(true);
    });

    it("lets a request at the cap through", () => {
      const fixed = JSON.stringify({ deviceId: "42", op: "set", text: "" });
      const text = "x".repeat(MAX_SINGLE_MESSAGE_BYTES - fixed.length);

      vi.mocked(globalThis.messnamed).mockClear();
      void requestPluginHost("42", "set", { text });

      expect(globalThis.messnamed).toHaveBeenCalledTimes(1);
    });

    it("is refused for a probe too, without asking the bus", () => {
      vi.mocked(globalThis.messnamed).mockClear();

      expect(
        probePluginHost("42", "params", { search: big.text }),
      ).toStrictEqual({
        success: false,
        error: expect.stringContaining("device id 42 (params) too large"),
        tooLarge: true,
      });
      expect(globalThis.messnamed).not.toHaveBeenCalled();
    });
  });

  describe("askAnalyzerStatus", () => {
    it("returns every analyzer's answer, and names no device", () => {
      vi.mocked(globalThis.messnamed).mockImplementationOnce(
        (_bus: string, ...args: unknown[]) => {
          for (const status of [
            { success: true, listener: true, playing: true, filing: false },
            { success: true, listener: true, playing: false, filing: true },
          ]) {
            plugin_host_response(args[1] as string, JSON.stringify(status));
          }

          plugin_host_response(args[1] as string, "cut short");
        },
      );

      expect(askAnalyzerStatus()).toStrictEqual([
        { playing: true, filing: false },
        { playing: false, filing: true },
      ]);
      expect(latestBusMessage().payload).toStrictEqual({
        op: "listener_status",
      });
    });

    it("returns nothing at once when no analyzer answers", () => {
      expect(askAnalyzerStatus()).toStrictEqual([]);
    });
  });

  describe("probePluginHost", () => {
    it("returns the reply a wrapper sends during the call", () => {
      vi.mocked(globalThis.messnamed).mockImplementationOnce(
        (_bus: string, ...args: unknown[]) => {
          plugin_host_response(
            args[1] as string,
            JSON.stringify({ success: true, plugin: "Serum 2" }),
          );
        },
      );

      expect(probePluginHost("42", "info")).toStrictEqual({
        success: true,
        plugin: "Serum 2",
      });
      expect(latestBusMessage().payload).toStrictEqual({
        deviceId: "42",
        op: "info",
      });
    });

    it("returns null at once when nothing answers", () => {
      const schedules: number[] = [];
      const restore = installTrackingTask(schedules);

      try {
        expect(probePluginHost("42", "params", { limit: 5 })).toBeNull();
        expect(schedules).toStrictEqual([]);
        expect(latestBusMessage().payload).toStrictEqual({
          deviceId: "42",
          op: "params",
          limit: 5,
        });
      } finally {
        restore();
      }
    });

    it("numbers each probe's request id after the one before", () => {
      void probePluginHost("42", "info");
      const first = latestBusMessage().requestId;

      void probePluginHost("42", "info");
      const second = latestBusMessage().requestId;

      expect(first).toMatch(/^plugin-host-\d+$/);
      expect(second).toBe(
        `plugin-host-${Number(first.replace("plugin-host-", "")) + 1}`,
      );
    });

    it("leaves nothing waiting once the probe is over", () => {
      const maxError = vi.spyOn(maxConsole, "maxError");

      void probePluginHost("42", "info");
      const { requestId } = latestBusMessage();

      plugin_host_response(requestId, JSON.stringify({ success: true }));

      expect(maxError).toHaveBeenCalledWith(
        `Received plugin_host_response for unknown request: ${requestId}`,
      );
    });

    it("lets a send failure through and leaves nothing waiting", () => {
      const maxError = vi.spyOn(maxConsole, "maxError");

      vi.mocked(globalThis.messnamed).mockImplementationOnce(() => {
        throw new Error("bus down");
      });

      expect(() => probePluginHost("42", "info")).toThrow("bus down");

      plugin_host_response(
        latestBusMessage().requestId,
        JSON.stringify({ success: true }),
      );

      expect(maxError).toHaveBeenCalledWith(
        expect.stringContaining("for unknown request"),
      );
    });
  });

  describe("unsavedPluginState", () => {
    it("gives the wrapper's reason when it didn't save", () => {
      expect(
        unsavedPluginState({ success: true, stateError: "no state saved" }),
      ).toBe("no state saved");
    });

    it("is undefined when the state was saved", () => {
      expect(unsavedPluginState({ success: true })).toBeUndefined();
    });

    it("ignores a reason that isn't text", () => {
      expect(
        unsavedPluginState({ success: true, stateError: 7 }),
      ).toBeUndefined();
    });
  });
});
