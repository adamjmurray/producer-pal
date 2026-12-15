// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude Code (Anthropic)
// SPDX-License-Identifier: MIT

// update-clip's `envelopes` when one line has too many points to send in one
// Max message: that line is refused, and the others still go.

import { beforeEach, describe, expect, it, vi } from "vitest";
import { requestNode } from "#src/live-api-adapter/protocols/node-request-v8-protocol.ts";
import { MAX_SINGLE_MESSAGE_BYTES } from "#src/shared/mcp-responses.ts";
import {
  setupMidiClipMock,
  setupUpdateClipMocks,
} from "#src/tools/clip/update/helpers/update-clip-test-helpers.ts";
import { updateClip } from "#src/tools/clip/update/update-clip.ts";

vi.mock(
  import("#src/live-api-adapter/protocols/node-request-v8-protocol.ts"),
  () => ({
    requestNode: vi.fn(),
    handleNodeResponse: vi.fn(),
  }),
);

/** 900 points with long values, too many for one Max message. */
const DENSE = Array.from(
  { length: 900 },
  (_, index) => `${index + 1}|1 0.1234567891`,
).join(" / ");

describe("updateClip - an envelope line too large to send", () => {
  beforeEach(() => {
    setupMidiClipMock(setupUpdateClipMocks().clip123);
    // Stands in for requestNode's own size check.
    vi.mocked(requestNode).mockImplementation(async (_route, args) =>
      JSON.stringify(args).length > MAX_SINGLE_MESSAGE_BYTES
        ? { success: false, error: "too large", tooLarge: true }
        : { success: true, result: { available: true, result: {} } },
    );
  });

  it("says the line has too many points, and still writes the rest", async () => {
    const result = await updateClip({
      id: "123",
      envelopes: `volume: ${DENSE}\npan: 1|1 0 / 2|1 1`,
    });

    // Only the line that fits is sent.
    expect(requestNode).toHaveBeenCalledTimes(1);
    expect(result).toStrictEqual(
      expect.objectContaining({
        envelopes: 1,
        detail: expect.stringMatching(
          /^envelope "volume": not written: 900 points are too many to send in one write \(about \d{3} fit\)$/,
        ),
      }),
    );
  });

  it("says the most points that fit with the rest of the request", async () => {
    // Bars 300-1199: every point spells its time in 4 digits, so all are one size.
    const half = (from: number) =>
      Array.from(
        { length: 450 },
        (_, index) => `${index + from}|1 0.1234567891`,
      ).join(" / ");

    const result = await updateClip({
      id: "123",
      envelopes: `volume: ${half(300)} / ${half(750)}`,
    });
    const fit = Number(/about (\d+) fit/.exec(JSON.stringify(result))?.[1]);

    // Nothing was sent. Two halves that do fit give the points as sent.
    expect(requestNode).not.toHaveBeenCalled();

    await updateClip({ id: "123", envelopes: `volume: ${half(300)}` });
    await updateClip({ id: "123", envelopes: `volume: ${half(750)}` });

    const [[route, args], [, more]] = vi.mocked(requestNode).mock.calls as [
      [string, { points: unknown[] }],
      [string, { points: unknown[] }],
    ];
    const points = [...args.points, ...more.points];
    const fits = (count: number): boolean =>
      JSON.stringify({
        route,
        args: { ...args, points: points.slice(0, count) },
      }).length <= MAX_SINGLE_MESSAGE_BYTES;

    expect(fits(fit)).toBe(true);
    expect(fits(fit + 1)).toBe(false);
  });

  it("still says too many when the send itself turns a line away", async () => {
    // The up-front size is an estimate; the send has the last word.
    vi.mocked(requestNode).mockResolvedValue({
      success: false,
      error: "too large",
      tooLarge: true,
    });

    const result = await updateClip({
      id: "123",
      envelopes: "volume: 1|1 0 / 2|1 1",
    });

    expect(result).toStrictEqual(
      expect.objectContaining({
        envelopes: 0,
        detail: expect.stringMatching(
          /^envelope "volume": not written: 2 points are too many to send in one write \(about 1 fit\)$/,
        ),
      }),
    );
  });
});
