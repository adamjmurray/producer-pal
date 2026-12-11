// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { beforeEach, describe, expect, it, vi } from "vitest";
import { answerHostDevice } from "#src/live-api-adapter/protocols/host-device-answer.ts";
import { handleNodeResponse } from "#src/live-api-adapter/protocols/node-request-v8-protocol.ts";
import {
  latestOutletPayload,
  latestOutletRequestId,
} from "#src/live-api-adapter/protocols/tests/v8-protocol-test-helpers.ts";
import { HOST_DEVICE_ROUTE } from "#src/shared/max/contracts/device-install-contract.ts";
import { maxError } from "#src/shared/max/v8-max-console.ts";
import { registerMockObject } from "#src/test/mocks/mock-registry.ts";

vi.mock(import("#src/shared/max/v8-max-console.ts"), () => ({
  maxLog: vi.fn(),
  info: vi.fn(),
  emitWarning: vi.fn(),
  maxError: vi.fn(),
}));

const PATH = "live_set tracks 2 devices 0";

describe("answerHostDevice", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  /**
   * @param returnPath - The path the device reports
   * @param name - The name it reports
   */
  function deviceAt(returnPath: string, name = "Producer_Pal 2.5.0"): void {
    registerMockObject("this_device", {
      path: "this_device",
      returnPath,
      properties: { name },
    });
  }

  /**
   * Answer, and reply as Node would.
   * @param response - Node's response wrapper; a success when not given
   * @returns What the device sent
   */
  function answerWith(response?: object) {
    answerHostDevice();

    const sent = latestOutletPayload<{ route: string; args: object }>(
      "node_request",
    );

    handleNodeResponse(
      latestOutletRequestId("node_request"),
      JSON.stringify(response ?? { success: true, result: {} }),
    );

    return sent;
  }

  it("tells Node its path and its name, renamed or not", () => {
    deviceAt(PATH);

    expect(answerWith()).toStrictEqual({
      route: HOST_DEVICE_ROUTE,
      args: { path: PATH, name: "Producer_Pal 2.5.0" },
    });
    expect(maxError).not.toHaveBeenCalled();
  });

  it("sends nothing to go on when the device has no path", () => {
    deviceAt("");

    expect(answerWith().args).toStrictEqual({});
  });

  it("sends nothing to go on, and says why, when Live won't say", () => {
    const g = globalThis as Record<string, unknown>;
    const original = g.LiveAPI;

    g.LiveAPI = {
      from: vi.fn(() => {
        throw new Error("no Live API");
      }),
    };

    try {
      expect(answerWith().args).toStrictEqual({});
    } finally {
      g.LiveAPI = original;
    }

    expect(maxError).toHaveBeenCalledWith(
      expect.stringContaining("couldn't read its own device: no Live API"),
    );
  });

  it("says so when the answer doesn't get through", async () => {
    deviceAt(PATH);
    answerWith({ success: false, error: "timed out" });

    await vi.waitFor(() => {
      expect(maxError).toHaveBeenCalledWith(
        expect.stringContaining("where the device is (timed out)"),
      );
    });
  });
});
