// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// A point past where the clip ends never plays, and the end is whichever of the
// loop end and the end marker is further out.

import { beforeEach, describe, expect, it, vi } from "vitest";
import { requestNode } from "#src/live-api-adapter/protocols/node-request-v8-protocol.ts";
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

describe("updateClip - an envelope point against the clip's end", () => {
  beforeEach(() => {
    // A loop of 1 bar inside 2 bars of content: the clip runs to the second.
    setupMidiClipMock(setupUpdateClipMocks().clip123, {
      loop_end: 4,
      end_marker: 8,
    });
    vi.mocked(requestNode).mockReset();
    vi.mocked(requestNode).mockResolvedValue({
      success: true,
      result: { available: true, result: {} },
    });
  });

  it("says nothing of a point between the loop end and the end marker", async () => {
    const result = await updateClip({
      id: "123",
      envelopes: "volume: 2|1 0.2 / 2|3 0.8",
    });

    expect(result).toStrictEqual(expect.objectContaining({ envelopes: 1 }));
    expect(result).not.toHaveProperty("detail");
  });

  it("says a point past the further of the two never plays", async () => {
    const result = await updateClip({
      id: "123",
      envelopes: "volume: 2|1 0.2 / 3|2 0.8",
    });

    expect(result).toStrictEqual(
      expect.objectContaining({
        envelopes: 1,
        detail: expect.stringContaining(
          "point 3|2 is past the clip end (3|1), so it never plays",
        ),
      }),
    );
  });
});
