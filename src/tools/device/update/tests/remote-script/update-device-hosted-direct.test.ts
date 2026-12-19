// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// What a hosted write tells its caller as it goes: when it may have changed
// something, how long it waits, and which entry another one replaced. Called
// straight through writeHostedParams, since the call's own entry hides these.

import { beforeEach, describe, expect, it, vi } from "vitest";
import { installTrackingTask } from "#src/live-api-adapter/protocols/tests/v8-protocol-test-helpers.ts";
import { clearMockRegistry } from "#src/test/mocks/mock-registry.ts";
import {
  type WrapperMessage,
  infoReply,
  installWrapper,
  registerWrapperDevice,
} from "#src/tools/device/tests/helpers/plugin-host-wrapper-fixtures.ts";
import {
  hostedValueRequest,
  writeHostedParams,
} from "../../helpers/call/hosted-params.ts";
import { livePath } from "../update-device-test-helpers.ts";

const DONE = {
  ok: true,
  index: 8,
  name: "Tap Left",
  value: 0.5,
  display: "60",
};

/**
 * Have a wrapper that hosts Serum 2 answer a write with these results.
 * @param results - One per entry sent
 */
function answerWith(results: WrapperMessage[]): void {
  installWrapper({
    info: () => infoReply("Serum 2"),
    write: () => ({ success: true, params: results }),
  });
}

/**
 * Write entries to the wrapper at device-123.
 * @param entries - The entries, in order
 * @param call - What the call tells the write
 * @param call.deadline - The request deadline
 * @param call.landed - Told what may have landed
 * @returns What settled, by entry
 */
async function write(
  entries: Array<{ name?: string; id?: string; value: string }>,
  call: { deadline?: number | null; landed?: (phrase: string) => void } = {},
): Promise<Map<object, unknown[]> | undefined> {
  return (await writeHostedParams(
    LiveAPI.from("id device-123"),
    entries,
    {},
    { deadline: call.deadline, landed: call.landed ?? vi.fn() },
  )) as Map<object, unknown[]> | undefined;
}

describe("writeHostedParams", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    clearMockRegistry();
    registerWrapperDevice({ path: String(livePath.track(0).device(0)) });
  });

  it("tells the call a param may have changed when the wrapper threw after moving it", async () => {
    answerWith([
      { ok: false, kind: "changed", index: 8, name: "Tap Left", error: "boom" },
    ]);
    const landed = vi.fn();

    await write([{ name: "Tap Left", value: "60" }], { landed });

    expect(landed).toHaveBeenCalledExactlyOnceWith("params");
  });

  it("tells the call nothing when no param changed", async () => {
    answerWith([DONE]);
    const landed = vi.fn();

    await write([{ name: "Tap Left", value: "60" }], { landed });

    expect(landed).not.toHaveBeenCalled();
  });

  it("writes with no deadline, whether it's left out or null", async () => {
    answerWith([DONE]);

    for (const deadline of [undefined, null]) {
      const settled = await write([{ name: "Tap Left", value: "60" }], {
        deadline,
      });

      expect([...(settled?.values() ?? [])]).toStrictEqual([
        [expect.objectContaining({ name: "Tap Left" })],
      ]);
    }
  });

  it("waits the usual time for the wrapper when the request has no deadline", async () => {
    answerWith([DONE]);
    const schedules: number[] = [];
    const restore = installTrackingTask(schedules);

    try {
      await write([{ name: "Tap Left", value: "60" }]);
    } finally {
      restore();
    }

    expect(schedules[0]).toBe(20_000);
  });

  it("waits for the wrapper no longer than the time the request has left", async () => {
    answerWith([DONE]);
    const schedules: number[] = [];
    const restore = installTrackingTask(schedules);

    try {
      await write([{ name: "Tap Left", value: "60" }], {
        deadline: Date.now() + 1500,
      });
    } finally {
      restore();
    }

    expect(schedules[0]).toBeGreaterThan(0);
    expect(schedules[0]).toBeLessThanOrEqual(1500);
  });

  it("settles both entries, the replaced one as named again and the replacement as failed", async () => {
    // Turning that pair into one failure for the call is the tool's job, and is
    // tested in update-device-hosted-params.test.ts.
    answerWith([
      { superseded: 1, index: 8, name: "Tap Left" },
      { ok: false, kind: "nomatch", error: "nothing displays as x" },
    ]);
    const entries = [
      { name: "Tap Left", value: "40" },
      { id: "h8", value: "x" },
    ];
    const settled = await write(entries);

    expect(settled?.get(entries[0] as object)).toStrictEqual([
      {
        name: "Tap Left",
        detail: "named again as id h8 later in this call",
      },
    ]);
    expect(settled?.get(entries[1] as object)).toStrictEqual([
      { id: "h8", ok: false, detail: "not set: nothing displays as x" },
    ]);
  });
});

describe("hostedValueRequest", () => {
  it("sends the text trimmed, with the number it reads as", () => {
    expect(hostedValueRequest("  3 kHz ", "Freq")).toStrictEqual({
      text: "3 kHz",
      number: 3000,
    });
  });

  it("doesn't call an empty value a bare number", () => {
    expect(hostedValueRequest("  ", "Freq")).toStrictEqual({ text: "" });
  });

  // The wrapper reads "+inf" itself; parsing it here would lose the word.
  it.each(["+inf dB", "+inf"])("sends %s as text alone", (value) => {
    expect(hostedValueRequest(value, "Gain")).toStrictEqual({ text: value });
  });

  it("flags a number with no unit as bare", () => {
    expect(hostedValueRequest("0.8", "Freq")).toStrictEqual({
      text: "0.8",
      number: 0.8,
      bare: true,
    });
  });
});
