// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from "vitest";
import { SAMPLE_AUDIO_READ_TIMEOUT_MS } from "#src/shared/max/contracts/sample-audio-contract.ts";
import { formatSuccessResponse } from "#src/shared/mcp-responses.ts";
import { buildWav, WAV_FLOAT } from "../../audio-files/build-wav.ts";
import { listenDelivery } from "../listen-delivery.ts";
import { type Take } from "../listen-types.ts";
import { recordTakes } from "../record-takes.ts";

function recordWithRemaining(remaining: number) {
  const clock = vi.spyOn(Date, "now").mockReturnValue(0);
  const deadline = 10000;
  const call = vi.fn(async () => {
    clock.mockReturnValue(deadline - remaining);

    return formatSuccessResponse({ setId: "set" });
  });

  return recordTakes(
    {
      session: { sessionId: "s", owner: "listener", expires: deadline },
      deadline,
      call,
      cancel: call,
      signal: new AbortController().signal,
    },
    { path: "t1", start: "1|1", length: "1beat" },
  );
}

describe("listening deadlines", () => {
  it("skips the WAV read if Live used the whole request budget", async () => {
    const timeout = vi.spyOn(AbortSignal, "timeout");

    await expect(recordWithRemaining(0)).rejects.toThrow("Listening timed out");
    expect(timeout).not.toHaveBeenCalled();
  });

  it.each([
    [100, 100],
    [6000, SAMPLE_AUDIO_READ_TIMEOUT_MS],
  ])("limits the WAV read with %i ms left", async (remaining, budget) => {
    const timeout = vi
      .spyOn(AbortSignal, "timeout")
      .mockReturnValue(AbortSignal.abort());

    await expect(recordWithRemaining(remaining)).rejects.toThrow(
      "Reading the captured WAV timed out",
    );
    expect(timeout).toHaveBeenCalledExactlyOnceWith(budget);
  });

  it("keeps the capture ID without decoding audio after expiry", () => {
    const info = { captureId: "saved" } as Take["info"];
    const { content } = listenDelivery(
      [{ info, wav: Buffer.alloc(0) }],
      {},
      {},
      Date.now(),
    );

    expect(content).toHaveLength(1);
    expect(JSON.parse(content[0]!.text)).toStrictEqual({
      ...info,
      output: "metadata",
      detail: expect.stringContaining("timed out"),
    });
  });

  it("omits audio when encoding runs past the request deadline", () => {
    const info = {
      captureId: "saved",
      sampleRate: 48000,
      frames: 480,
    } as Take["info"];
    const wav = buildWav(
      {
        sampleRate: 48000,
        channels: 2,
        formatTag: WAV_FLOAT,
        bitsPerSample: 32,
      },
      Buffer.alloc(480 * 8),
    );

    vi.spyOn(Date, "now").mockReturnValue(100);
    vi.spyOn(performance, "now").mockReturnValueOnce(0).mockReturnValue(50);
    const { content } = listenDelivery(
      [{ info, wav }],
      { quality: "original" },
      {},
      150,
    );

    expect(content).toHaveLength(1);
    expect(content[0]?.text).toContain("attachment timed out");
  });
});
