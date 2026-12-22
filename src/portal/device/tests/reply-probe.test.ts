// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it, vi } from "vitest";
import { answerOfflineCall } from "../../offline/offline-call.ts";
import { fakeOfflineDeps } from "../../offline/tests/offline-test-helpers.ts";
import { checkReply, type ReplyCheck } from "../check-reply.ts";
import { ReplyProbe } from "../reply-probe.ts";
import { type FakeDevice, fakeDevice } from "./check-reply-test-helpers.ts";

const DEVICE_URL = "http://127.0.0.1:3350/mcp";

/**
 * @param result - What every probe finds
 * @returns A check that finds `result`, to count its runs
 */
function checkingAs(result: ReplyCheck): {
  check: ReturnType<typeof vi.fn<(mcpUrl: string) => Promise<ReplyCheck>>>;
} {
  return { check: vi.fn((_mcpUrl: string) => Promise.resolve(result)) };
}

describe("ReplyProbe", () => {
  it("keeps a silent device's answer until reset", async () => {
    const { check } = checkingAs("silent");
    const probe = new ReplyProbe(check, DEVICE_URL);

    expect(await probe.altered()).toBe(false);
    expect(await probe.altered()).toBe(false);
    expect(check).toHaveBeenCalledTimes(1);
    expect(check).toHaveBeenCalledWith(DEVICE_URL);

    probe.reset();
    await probe.altered();

    expect(check).toHaveBeenCalledTimes(2);
  });

  it("holds a silent result until reset, and holds no other", async () => {
    const silent = new ReplyProbe(checkingAs("silent").check, DEVICE_URL);
    const other = new ReplyProbe(checkingAs("other").check, DEVICE_URL);

    expect(silent.heldSilent()).toBe(false);

    await silent.altered();
    await other.altered();

    expect(silent.heldSilent()).toBe(true);
    expect(other.heldSilent()).toBe(false);

    silent.reset();

    expect(silent.heldSilent()).toBe(false);
  });

  it("does not hold a silent result that arrives after a reset", async () => {
    let finish: (result: ReplyCheck) => void = () => {};
    const probe = new ReplyProbe(
      () => new Promise<ReplyCheck>((resolve) => (finish = resolve)),
      DEVICE_URL,
    );
    const running = probe.altered();

    probe.reset();
    finish("silent");
    await running;

    expect(probe.heldSilent()).toBe(false);
  });

  it.each<[ReplyCheck, boolean]>([
    ["altered", true],
    ["other", false],
  ])("asks again after a quick %s answer", async (result, altered) => {
    const { check } = checkingAs(result);
    const probe = new ReplyProbe(check, DEVICE_URL);

    expect(await probe.altered()).toBe(altered);
    expect(await probe.altered()).toBe(altered);
    expect(check).toHaveBeenCalledTimes(2);
  });

  it("shares a probe that is still running", async () => {
    const { check } = checkingAs("other");
    const probe = new ReplyProbe(check, DEVICE_URL);

    await Promise.all([probe.altered(), probe.altered(), probe.altered()]);

    expect(check).toHaveBeenCalledTimes(1);
  });

  it("doesn't keep a probe that failed", async () => {
    const check = vi
      .fn<(mcpUrl: string) => Promise<ReplyCheck>>()
      .mockRejectedValueOnce(new Error("boom"))
      .mockResolvedValue("silent");
    const probe = new ReplyProbe(check, DEVICE_URL);

    await expect(probe.altered()).rejects.toThrow("boom");
    expect(await probe.altered()).toBe(false);
    expect(check).toHaveBeenCalledTimes(2);
  });

  it("doesn't keep an answer that was running when it was reset", async () => {
    const { check } = checkingAs("silent");
    const probe = new ReplyProbe(check, DEVICE_URL);
    const running = probe.altered();

    probe.reset();
    await running;
    await probe.altered();

    expect(check).toHaveBeenCalledTimes(2);
  });
});

describe("offline calls to a device that accepts and never answers", () => {
  let device: FakeDevice | undefined;

  afterEach(async () => {
    await device?.close();
    device = undefined;
  });

  it("wait for the probe once, then answer straight away", async () => {
    device = await fakeDevice("silent");

    const check = vi.fn((mcpUrl: string) => checkReply(mcpUrl, 50));
    const probe = new ReplyProbe(check, device.url);
    const call = {
      name: "ppal-read-live-set",
      args: {},
      manageOffered: true,
      connect: () => Promise.reject(new Error("no device")),
      mcpUrl: device.url,
      replyAltered: () => probe.altered(),
    };
    const deps = fakeOfflineDeps();

    for (let i = 0; i < 4; i++) {
      const response = await answerOfflineCall(call, deps);

      expect(response.content[0]?.text).toContain("Cannot connect");
    }

    expect(check).toHaveBeenCalledTimes(1);
  });
});
