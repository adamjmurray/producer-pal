// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { access, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { describe, expect, it, vi } from "vitest";
import {
  formatErrorResponse,
  formatSuccessResponse,
} from "#src/shared/mcp-responses.ts";
import { type McpResponse } from "../../../max-api-adapter.ts";
import { buildWav, WAV_FLOAT } from "../../audio-files/build-wav.ts";
import { listen } from "../listen.ts";
import { type CallDevice, type ListenArgs } from "../listen-types.ts";

const phrase = {
  path: "t1",
  start: "1|1",
  length: "1beat",
  preroll: "0bar",
  quality: "original",
} as const;

function track(response: McpResponse) {
  expect(response.isError).not.toBe(true);

  return JSON.parse(String(response.content[0]?.text)) as {
    sessionId: string;
    captureId: string;
    passes: number;
  };
}

const calibration = { setId: "fixture", sampleRate: 48000, offsetFrames: 20 };

function expectFailure(response: McpResponse, message: string) {
  expect(response.isError).toBe(true);
  expect(response.content[0]?.text).toContain(message);
}

function fixture(overrides: object = {}) {
  return vi.fn<CallDevice>(async (_tool, args) => {
    const {
      action,
      wavPath,
      path = "t1",
      id = "12",
      tap = "post-fx",
    } = args as Record<string, string>;

    if (action === "end") {
      return formatSuccessResponse({ released: true });
    }

    if (action === "status") {
      return formatSuccessResponse({ setId: "fixture" });
    }

    const samples = Buffer.alloc(9 * 4 * 48000);

    for (let i = 100; i < 48000; i++) {
      samples.writeFloatLE(((i - 100) % 24000) / 24000, (9 * i + 8) * 4);
      samples.writeFloatLE(0.2, (9 * i + 2) * 4);
    }

    const bytes = buildWav(
      {
        sampleRate: 48000,
        bitsPerSample: 32,
        channels: 9,
        formatTag: WAV_FLOAT,
      },
      samples,
    );

    await writeFile(String(wavPath), bytes);

    return formatSuccessResponse({
      setId: "fixture",
      complete: true,
      sampleRate: 48000,
      firstClock: { running: 1, flags: 18, ppq: 0 },
      lastClock: { running: 1, flags: 18, ppq: 1.1 },
      inputs: path.split(",").map((source, index) => ({
        id: index === 0 ? id : "13",
        path: source,
        trackName: "Muted",
        pair: index + 1,
        tap,
        changed: index > 0,
      })),
      range: { from: 0, begin: 0, end: 1, bars: [0], tempo: 120, tail: 0 },
      ...overrides,
    });
  });
}

describe("listen", () => {
  it("repeats the route with a new id, then compares the cached takes offline", async () => {
    const device = fixture();
    const first = track(await listen(phrase, device));
    const { sessionId } = first;
    const repeat = track(await listen({ sessionId }, device));

    expect(repeat.captureId).not.toBe(first.captureId);
    expect(device.mock.calls[1]?.[1]).toStrictEqual(
      expect.objectContaining({
        expectedIds: ["12"],
        path: "t1",
      }),
    );
    const result = await listen(
      {
        action: "compare",
        sessionId,
        a: { captureId: first.captureId },
        b: { captureId: repeat.captureId },
      },
      device,
    );

    expect(track(result)).toStrictEqual(
      expect.objectContaining({
        passes: 0,
        a: expect.objectContaining({ captureId: first.captureId }),
        b: expect.objectContaining({ captureId: repeat.captureId }),
        mismatches: [],
      }),
    );
    expect(result.content.map((x) => x.type)).toStrictEqual([
      "text",
      "audio",
      "audio",
    ]);
    expect(device).toHaveBeenCalledTimes(2);
  });

  it("reports the active selection and releases it without deleting audio", async () => {
    const device = fixture();
    const { sessionId } = track(await listen({ action: "status" }, device));

    expect(
      track(await listen({ action: "end-session", sessionId }, device)),
    ).toStrictEqual({ released: true });
    expect(device).toHaveBeenCalledTimes(1);
    const take = await listen(
      { ...phrase, sessionId, calibration, label: "Verse", output: "metadata" },
      device,
    );

    expect(take.content).toHaveLength(1);
    expect(track(take)).toStrictEqual(
      expect.objectContaining({
        passes: 1,
        sessionId,
        label: "Verse",
        tap: "post-fx",
        offsetFrames: 20,
        frames: 24000,
        tempo: 120,
        trackName: "Muted",
        timingVerified: false,
      }),
    );
    const status = { action: "status", sessionId } as const;

    expect(track(await listen(status, device))).toStrictEqual(
      expect.objectContaining({
        captureCount: 1,
        selection: expect.objectContaining({ ...phrase, expectedIds: ["12"] }),
      }),
    );
    const repeat = await listen({ sessionId, restore: true }, device);

    expect(repeat.content).toHaveLength(1);
    expect(track(repeat)).toStrictEqual(
      expect.objectContaining({ offsetFrames: 0 }),
    );
    expect(device.mock.calls.at(-1)?.[1]).toStrictEqual(
      expect.objectContaining({
        action: "end",
        setId: "fixture",
      }),
    );
    expect(track(await listen(status, device))).toStrictEqual({
      sessionId,
      setId: "fixture",
      captureCount: 2,
    });
    expectFailure(await listen({ sessionId }, device), "Provide path or id");
  });

  it("records multiple inputs in one pass", async () => {
    const device = fixture();
    const response = await listen(
      { ...phrase, path: undefined, paths: "t1,t2", pin: true },
      device,
    );

    expect(response.content.map((x) => x.type)).toStrictEqual([
      "text",
      "audio",
      "audio",
    ]);
    expect(track(response)).toStrictEqual(
      expect.objectContaining({
        passes: 1,
        simultaneous: true,
        captures: [
          expect.objectContaining({
            path: "t1",
            id: "12",
            routingChanged: false,
            pinned: true,
          }),
          expect.objectContaining({
            path: "t2",
            id: "13",
            routingChanged: true,
            pinned: true,
          }),
        ],
      }),
    );
    expect(device).toHaveBeenCalledTimes(1);
  });

  it("lists, pins, retrieves and deletes without calling Live", async () => {
    const device = fixture();
    const { sessionId, captureId } = track(
      await listen(
        { ...phrase, path: undefined, ids: "12", output: "metadata" },
        device,
      ),
    );
    const ref = { sessionId, captureId };
    const list = { action: "list", sessionId } as const;
    const pin = { action: "pin", ...ref } as const;

    expect(track(await listen(pin, device))).toStrictEqual({
      captureId,
      pinned: true,
    });
    expect(track(await listen(list, device))).toStrictEqual(
      expect.objectContaining({
        captures: [expect.objectContaining({ captureId, pinned: true })],
      }),
    );
    expect(track(await listen({ ...pin, pin: false }, device))).toStrictEqual({
      captureId,
      pinned: false,
    });
    const retrieve = {
      action: "retrieve",
      ...ref,
      start: "0.1s",
      length: "0.2s",
      quality: "original",
    } as const;
    const excerpt = await listen(retrieve, device);

    expect(track(excerpt)).toStrictEqual(
      expect.objectContaining({
        captureId,
        passes: 0,
        audioFrames: 9600,
        excerptStartSeconds: 0.1,
      }),
    );
    expect(excerpt.content[1]?.type).toBe("audio");
    expect(
      track(await listen({ action: "delete", ...ref }, device)),
    ).toStrictEqual({
      captureId,
      deleted: true,
    });
    expect(track(await listen(list, device))).toStrictEqual({
      sessionId,
      captures: [],
    });
    expectFailure(await listen(retrieve, device), "Unknown or expired capture");
    expectFailure(
      await listen({ action: "retrieve", sessionId }, device),
      "Provide a captureId",
    );
    expect(device).toHaveBeenCalledTimes(1);
  });

  it.each(["a", "b"])(
    "reuses cached %s's window on the other side",
    async (side) => {
      const device = fixture();
      const { sessionId, captureId } = track(
        await listen({ ...phrase, restore: true, tail: "0s" }, device),
      );
      const cached = { captureId };
      const live = { id: "34", tap: "pre-fx" } as const;
      const sides =
        side === "a" ? { a: cached, b: live } : { a: live, b: cached };
      const result = await listen(
        { action: "compare", sessionId, ...sides, output: "metadata" },
        device,
      );

      expect(track(result)).toStrictEqual(
        expect.objectContaining({
          passes: 1,
          mismatches: ["tap"],
          [side]: expect.objectContaining(cached),
          [side === "a" ? "b" : "a"]: expect.objectContaining({
            ...live,
            start: "1|1",
            length: "1beat",
            preroll: "0bar",
            tail: "0s",
          }),
        }),
      );
      expect(device.mock.calls.at(-1)?.[1]).toStrictEqual(
        expect.objectContaining({
          ...live,
          lengthQ: 1,
          preBars: 0,
        }),
      );
      expect(device).toHaveBeenCalledTimes(3);
    },
  );

  it("keeps the cached window after a different take", async () => {
    const device = fixture();
    const { sessionId, captureId } = track(
      await listen({ ...phrase, preroll: undefined }, device),
    );

    track(await listen({ ...phrase, sessionId }, device));
    const result = await listen(
      { sessionId, action: "compare", a: { captureId }, b: { path: "t2" } },
      device,
    );

    expect(track(result)).toStrictEqual(
      expect.objectContaining({ mismatches: [] }),
    );
    expect(device.mock.calls.at(-1)?.[1]).toStrictEqual(
      expect.objectContaining({ preBars: 1 }),
    );
  });

  it("does not release a session mid-take", async () => {
    const device = fixture();
    const { sessionId } = track(await listen({ action: "status" }, device));
    const take = listen({ ...phrase, sessionId }, device);
    const end = await listen({ action: "end-session", sessionId }, device);

    await take;
    expectFailure(end, "active");
  });

  it("runs two live passes in order and reports mismatches", async () => {
    const device = fixture();
    const a = { path: "t1", tap: "post-fx" } as const;
    const b = { id: "34", tap: "post-mixer" } as const;
    const result = await listen(
      {
        action: "compare",
        a,
        b,
        start: "1|1",
        length: "1beat",
        quality: "original",
      },
      device,
    );

    expect(track(result)).toStrictEqual(
      expect.objectContaining({
        passes: 2,
        a: expect.objectContaining(a),
        b: expect.objectContaining(b),
        mismatches: ["tap"],
        timingVerified: false,
      }),
    );
    expect(device.mock.calls.map((call) => call[1])).toStrictEqual([
      expect.objectContaining(a),
      expect.objectContaining({ ...b, setId: "fixture" }),
    ]);
  });

  it.each<[ListenArgs, string]>([
    [{ ...phrase, captureId: "cached" }, "retrieve"],
    [{ ...phrase, a: { path: "t1" } }, "compare"],
    [{ action: "list" }, "Provide the sessionId"],
    [{ ...phrase, paths: "t2" }, "one spelling"],
    [{ id: "12", ids: "12" }, "one spelling"],
    [{ action: "compare", a: { captureId: "" } }, "Unknown or expired capture"],
    [{ action: "compare" }, "one captureId"],
    [{ action: "compare", a: { id: "1,2" } }, "one captureId"],
    [{ action: "compare", a: { path: "t0,t1" } }, "one captureId"],
    [{ action: "compare", a: { id: "1", path: "t1" } }, "one captureId"],
    [
      { action: "compare", a: { captureId: "foreign", tap: "main" } },
      "already has a tap",
    ],
  ])("rejects %o before playback", async (args, message) => {
    const device = fixture();

    expectFailure(await listen(args, device), message);
    expect(device).not.toHaveBeenCalled();
  });
});

describe("listen failures", () => {
  it("keeps the original Set identity on a changed reply", async () => {
    const device = fixture();
    const { sessionId } = track(await listen(phrase, device));

    device.mockImplementationOnce(fixture({ setId: "other" }));
    expectFailure(
      await listen({ sessionId }, device),
      "Set or capture device changed",
    );
    expect(device.mock.calls[2]?.[1]).toStrictEqual(
      expect.objectContaining({ action: "end", setId: "fixture" }),
    );
  });

  it("does not retry a rejected release", async () => {
    const device = fixture();

    device
      .mockImplementationOnce(fixture())
      .mockResolvedValueOnce(formatSuccessResponse({ released: false }));
    expectFailure(
      await listen({ ...phrase, restore: true }, device),
      "Check the capture routes",
    );
    expect(device).toHaveBeenCalledTimes(2);
  });

  it("allows cleanup even after the request deadline", async () => {
    const device = fixture();
    const { sessionId } = track(await listen(phrase, device));

    expectFailure(
      await listen({ sessionId }, device, { timeoutMs: 0 }),
      "timed out",
    );
    expect(device.mock.calls[1]?.[1]).toStrictEqual(
      expect.objectContaining({ action: "end" }),
    );
  });

  it("reserves attachment time before starting Live", async () => {
    const device = fixture();

    expectFailure(
      await listen(phrase, device, { timeoutMs: 4000 }),
      "timed out",
    );
    expect(device).not.toHaveBeenCalled();
  });

  it("does not start an aborted request", async () => {
    const device = fixture();

    expectFailure(
      await listen(phrase, device, {
        signal: AbortSignal.abort(new Error("gone")),
      }),
      "gone",
    );
    expect(device).not.toHaveBeenCalled();
  });

  it("cancels only the active owner and releases routes even if cancel fails", async () => {
    const controller = new AbortController();
    const cancel = vi.fn<CallDevice>().mockRejectedValue(new Error("offline"));
    const device = fixture().mockImplementationOnce(async () => {
      expectFailure(await listen(phrase, device), "Another capture is active");
      controller.abort(new Error("disconnected"));

      return formatSuccessResponse({ setId: "fixture" });
    });

    expectFailure(
      await listen(phrase, device, { signal: controller.signal }, cancel),
      "disconnected",
    );
    const { owner } = (device.mock.calls[0]?.[1] ?? {}) as { owner: string };

    expect(cancel).toHaveBeenCalledExactlyOnceWith(
      "ppal-listen",
      expect.objectContaining({ action: "cancel", owner }),
      { timeoutMs: 3000 },
    );
    expect(device.mock.calls[1]?.[1]).toStrictEqual({
      action: "end",
      setId: "fixture",
      owner,
    });
    expect(device.mock.calls[1]?.[2]?.signal).toBeUndefined();
  });

  it("redacts missing WAV paths and removes the recording directory", async () => {
    const device = fixture().mockResolvedValueOnce(
      formatSuccessResponse({ setId: "fixture" }),
    );
    const result = await listen(phrase, device);

    expectFailure(result, "Could not read the captured WAV");
    const { wavPath } = (device.mock.calls[0]?.[1] ?? {}) as {
      wavPath: string;
    };

    expect(result.content[0]?.text).not.toContain(dirname(wavPath));
    await expect(access(dirname(wavPath))).rejects.toStrictEqual(
      expect.objectContaining({
        code: "ENOENT",
      }),
    );
  });

  it.each([{ complete: false }, { setId: "" }])(
    "rejects incomplete captures %o",
    async (overrides) => {
      expectFailure(
        await listen(phrase, fixture(overrides)),
        "Capture did not finish",
      );
    },
  );

  it.each([{ setId: "elsewhere" }, { sampleRate: 44100 }])(
    "rejects stale calibration %o",
    async (overrides) => {
      const device = fixture();

      expectFailure(
        await listen(
          { ...phrase, calibration: { ...calibration, ...overrides } },
          device,
        ),
        "Calibration belongs to another Set or sample rate",
      );
      expect(device.mock.calls[1]?.[1]).toStrictEqual(
        expect.objectContaining({
          action: "end",
          setId: "fixture",
        }),
      );
    },
  );

  it("does not cache half a comparison and reports cleanup errors", async () => {
    const device = fixture();
    const { sessionId } = track(await listen({ action: "status" }, device));
    const record = fixture();

    device
      .mockImplementationOnce(record)
      .mockResolvedValueOnce(formatErrorResponse("DSP changed"))
      .mockResolvedValueOnce(
        formatSuccessResponse({ released: false, warnings: ["Route moved"] }),
      );
    const result = await listen(
      {
        sessionId,
        action: "compare",
        a: { path: "t1" },
        b: { path: "t2" },
        start: "1|1",
        length: "1beat",
      },
      device,
    );

    expectFailure(result, "DSP changed. Cleanup: Route moved");
    expect(
      track(await listen({ sessionId, action: "list" }, device)),
    ).toStrictEqual({
      sessionId,
      captures: [],
    });
  });

  it("explains release failure without device warnings", async () => {
    const device = fixture();
    const { sessionId } = track(await listen(phrase, device));

    device.mockResolvedValueOnce(formatSuccessResponse({ released: false }));
    expectFailure(
      await listen({ action: "end-session", sessionId }, device),
      "Check the capture routes",
    );
  });

  it("reports an empty device response", async () => {
    expectFailure(
      await listen(phrase, fixture().mockResolvedValueOnce({ content: [] })),
      "Missing capture response",
    );
  });
});
