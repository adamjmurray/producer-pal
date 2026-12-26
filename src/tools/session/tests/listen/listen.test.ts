// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { callTool } from "#src/live-api-adapter/live-api-adapter.ts";
import {
  registerMockObject,
  mockNonExistentObjects,
} from "#src/test/mocks/mock-registry.ts";
import { installCapture, take } from "./listen-fixtures.ts";

async function request(
  args: object,
  deadline = Date.now() + 54000,
): Promise<unknown> {
  return await callTool("ppal-listen", args, { deadline } as ToolContext);
}

describe("ppal-listen", () => {
  it("arms a single pass in caller order and sends no foreign ids", async () => {
    const heard = installCapture();
    const deadline = Date.now() + 30000;
    const result = await request(
      { ...take, id: "23", path: " mt, t1, t0 " },
      deadline,
    );

    expect(heard).toStrictEqual([
      { deviceId: "listener", op: "capture_info" },
      { deviceId: "capture-0", op: "capture_info" },
      {
        deviceId: "capture-0",
        op: "capture",
        action: "status",
        owner: "client",
      },
      {
        ...take,
        deviceId: "capture-0",
        op: "capture",
        action: "arm",
        deadline,
        sources: [
          { path: "rt0", name: "Source 3", tap: "post-fx" },
          { path: "mt", name: "Main", tap: "main" },
          { path: "t1", name: "Source 1", tap: "post-fx" },
          { path: "t0", name: "Source 0", tap: "post-fx" },
        ],
      },
      {
        deviceId: "capture-0",
        op: "capture",
        action: "start",
        owner: "client",
        setId: "set",
        armId: "armed",
        deadline,
      },
    ]);
    expect(result).toStrictEqual(
      expect.objectContaining({
        setId: "set",
        complete: true,
        firstClock: 1,
        lastClock: 2,
        sampleRate: 48000,
        inputs: [
          { path: "rt0", id: "23", pair: 1 },
          { path: "mt", id: "10", pair: 0 },
          { path: "t1", id: "21", pair: 2 },
          { path: "t0", id: "20", pair: 3 },
        ].map((input) => expect.objectContaining(input)),
      }),
    );
  });

  it("requires a session owner", async () => {
    await expect(request({ action: "status" })).rejects.toThrow(
      "Invalid capture request",
    );
  });

  it("refuses a stale id whose track disappeared", async () => {
    installCapture();
    registerMockObject("99", { type: "Track", path: "" });

    await expect(request({ ...take, id: "99" })).rejects.toThrow("99");
  });

  it.each([0, 2])("refuses %i devices", async (count) => {
    const heard = installCapture({}, count);

    await expect(request({ ...take, path: "mt" })).rejects.toThrow(
      /exactly one.*Main/,
    );
    expect(heard.every(({ op }) => op === "capture_info")).toBe(true);
  });

  it.each([
    [{ transport: true }, /stopped/],
    [{ recording: true }, /record/],
    [{ recording: null }, /record/],
    [{ active: true }, /busy/],
    [{ setId: null }, /Set/],
    [{ setId: "new" }, /Set/],
    [{ tempo: 0 }, /tempo/],
    [{ success: false, error: "No DSP" }, /No DSP/],
  ] as const)("won't arm after status %o", async (status, reason) => {
    const heard = installCapture({ status });

    await expect(request({ ...take, path: "t0" })).rejects.toThrow(reason);
    expect(heard.at(-1)?.action).toBe("status");
  });

  it.each([
    [{}, /id or path/],
    [{ path: "t0,,t1" }, /empty entry/],
    [{ path: "t0,t1,t2,rt0" }, /three/],
    [{ path: "t0,t1,t2,rt0,mt" }, /three/],
    [{ path: "t0,rt0", tap: "pre-fx" }, /audio input/],
    [{ path: "t0", id: "20" }, /twice/],
    [{ path: "t0,t4" }, /audio/],
    [{ path: "t0,t100" }, /t100/],
    [{ id: "capture-0" }, /track/],
    [{ path: "t0", tap: "main" }, /Main/],
    [{ path: "mt", tap: "pre-fx" }, /Main/],
    [{ path: "t1", expectedIds: ["20"] }, /changed/],
  ] as const)(
    "checks the whole list before arming %o",
    async (args, reason) => {
      const heard = installCapture();

      mockNonExistentObjects();
      await expect(request({ ...take, ...args })).rejects.toThrow(reason);
      expect(heard.some(({ action }) => action === "arm")).toBe(false);
    },
  );

  it.each(["status", "end", "cancel"])(
    "forwards %s without starting playback",
    async (action) => {
      const heard = installCapture({
        [action]: { transport: true, active: true },
      });
      const args = {
        action,
        owner: "client",
        ...(action !== "status" && { setId: "set" }),
      };

      await expect(request(args)).resolves.toStrictEqual(
        expect.objectContaining({
          success: true,
          transport: true,
          active: true,
        }),
      );
      expect(heard.filter(({ op }) => op === "capture")).toStrictEqual([
        { deviceId: "capture-0", op: "capture", ...args },
      ]);
    },
  );

  it("cancels the first pass before Node knows its Set id", async () => {
    const heard = installCapture({
      status: { transport: true, active: true, owned: true },
      cancel: { released: true },
    });

    await expect(
      request({ action: "cancel", owner: "client" }),
    ).resolves.toStrictEqual({ success: true, released: true });
    expect(heard.at(-1)).toStrictEqual({
      deviceId: "capture-0",
      op: "capture",
      action: "cancel",
      setId: "set",
      owner: "client",
    });
  });

  it("does not arm or request status after the deadline", async () => {
    const heard = installCapture();

    await expect(
      request({ ...take, path: "mt" }, Date.now() - 1),
    ).rejects.toThrow(/deadline/);
    expect(heard.every(({ op }) => op === "capture_info")).toBe(true);
  });

  it("confirms the retained id and honors the tap on a repeat", async () => {
    const heard = installCapture({ status: { owned: true } });

    await request({ ...take, path: "t0", tap: "pre-fx", expectedIds: ["20"] });
    expect(heard.find(({ action }) => action === "arm")?.sources).toStrictEqual(
      [{ path: "t0", name: "Source 0", tap: "pre-fx" }],
    );
  });

  it.each([
    [{ success: false, error: "No plug-in host answered" }, /timed out/],
    [{ complete: false }, /did not finish/],
    [{ success: false }, /device failed/],
  ] as const)(
    "releases routes on incomplete playback %o",
    async (start, reason) => {
      const heard = installCapture({ start });

      await expect(request({ ...take, path: "mt" })).rejects.toThrow(reason);
      expect(heard.at(-1)?.action).toBe("cancel");
    },
  );

  it("reports user edits left untouched by cleanup", async () => {
    installCapture({
      start: { complete: false },
      cancel: { released: false, warnings: ["sidechain changed"] },
    });
    await expect(request({ ...take, path: "mt" })).rejects.toThrow(
      /Cleanup failed: sidechain changed/,
    );
  });

  it("counts preroll and tail against the deadline before routing", async () => {
    const heard = installCapture();

    await expect(
      request({ ...take, path: "mt", tail: 2 }, Date.now() + 5000),
    ).rejects.toThrow(/deadline/);
    expect(heard.at(-1)?.action).toBe("status");
  });

  it.each([
    [{ ready: false }, /arm/],
    [{ sampleRate: 44100 }, /sample rate/],
    [{ inputs: [] }, /source/],
    [
      {
        inputs: [
          { path: "t0", pair: 1, tap: "post-mixer", trackName: "Source 0" },
        ],
      },
      /source/,
    ],
    [
      {
        inputs: [
          { path: "t0", pair: 0, tap: "post-fx", trackName: "Source 0" },
        ],
      },
      /source/,
    ],
    [
      { inputs: [{ path: "t0", pair: 1, tap: "post-fx", trackName: "Other" }] },
      /source/,
    ],
    [{ inputs: [null] }, /source/],
    [{ range: null }, /deadline/],
    [{ range: { from: 0, end: 200, tempo: 120, tail: 0 } }, /deadline/],
    [{ success: false, error: "route failed" }, /route failed/],
  ] as const)(
    "cancels after a failed arm %o without playing",
    async (arm, reason) => {
      const heard = installCapture({ arm });

      await expect(request({ ...take, path: "t0" })).rejects.toThrow(reason);
      expect(heard.at(-1)).toStrictEqual(
        expect.objectContaining({
          action: "cancel",
          owner: "client",
          setId: "set",
        }),
      );
      expect(heard.some(({ action }) => action === "start")).toBe(false);
    },
  );

  it("reports both start and cleanup failures and what landed", async () => {
    const heard = installCapture({
      start: { success: false, error: "DSP off" },
      cancel: { success: false, error: "couldn't release" },
    });

    await expect(request({ ...take, path: "t0" })).rejects.toThrow(
      /DSP off.*couldn't release.*already changed:.*armed/,
    );
    expect(heard.at(-1)).toStrictEqual(
      expect.objectContaining({
        action: "cancel",
        owner: "client",
        setId: "set",
      }),
    );
  });
});
