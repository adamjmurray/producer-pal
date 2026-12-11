// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it, vi } from "vitest";
import { hostDeviceFromStatus } from "../host-device-status.ts";

const MCP_URL = "http://localhost:3350/mcp";
const DEVICE = {
  path: "live_set tracks 2 devices 0",
  name: "Producer_Pal 2.5.0",
};

/**
 * Answer every fetch with this.
 * @param answer - The response, or an error to throw
 * @returns The fetch spy
 */
function stubFetch(answer: Response | Error) {
  return vi
    .spyOn(globalThis, "fetch")
    .mockImplementation(() =>
      answer instanceof Error
        ? Promise.reject(answer)
        : Promise.resolve(answer),
    );
}

describe("hostDeviceFromStatus", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("reads the device off GET /status", async () => {
    const fetchSpy = stubFetch(
      Response.json({ version: "2.7.0", device: DEVICE }),
    );

    expect(await hostDeviceFromStatus(MCP_URL, 1000)).toStrictEqual(DEVICE);
    expect(fetchSpy.mock.calls[0]?.[0]).toStrictEqual(
      new URL("http://localhost:3350/status"),
    );
  });

  it.each([
    ["a device too old to say", Response.json({ version: "2.6.0" })],
    ["a device that couldn't read itself", Response.json({ device: null })],
    ["a refused request", new Response("Forbidden", { status: 403 })],
    ["no answer", new Error("aborted")],
  ])("gives null for %s", async (_, answer) => {
    stubFetch(answer);

    expect(await hostDeviceFromStatus(MCP_URL)).toBeNull();
  });
});
