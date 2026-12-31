// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

// A lookup waits as long as its call has left. Raising the tool timeout is only
// suggested to one that had less than an MCP client's usual limit.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { requestNode } from "#src/live-api-adapter/protocols/node-request-v8-protocol.ts";
import { resolveBrowserDevice } from "#src/tools/device/create/helpers/browser-devices.ts";

vi.mock(
  import("#src/live-api-adapter/protocols/node-request-v8-protocol.ts"),
  () => ({
    requestNode: vi.fn(),
    handleNodeResponse: vi.fn(),
  }),
);

const START = 1_000_000;
const CUT_SHORT =
  "the request ran out of time searching Live's browser; nothing was " +
  "created, re-run it. If it keeps happening, ask the user to raise " +
  "mcpTimeoutSeconds (builtInTimeoutSeconds for Producer Pal's own chat or " +
  "REST) in ~/.producer-pal/settings.json, max 120";
const TOO_LONG =
  "Live's browser took too long to search; nothing was created, re-run it";

let now = START;

describe.each([
  // What the default 58s and 120s timeouts leave a lookup.
  ["with an MCP client's timeout", 54_000, CUT_SHORT],
  ["with Producer Pal's own timeout", 116_000, TOO_LONG],
])("resolveBrowserDevice %s", (_, leftMs, reason) => {
  const deadline = START + leftMs;
  const failure = new Error(
    `could not look up "Pro-Q 4" in Live's browser: ${reason}`,
  );

  beforeEach(() => {
    now = START;
    vi.spyOn(Date, "now").mockImplementation(() => now);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("says why when the search ran out of time", async () => {
    vi.mocked(requestNode).mockResolvedValue({
      success: true,
      result: {
        available: true,
        error: "Live's browser did not answer within 8.5s",
        outOfTime: true,
      },
    });

    await expect(resolveBrowserDevice("Pro-Q 4", deadline)).rejects.toThrow(
      failure,
    );
  });

  it("says why when V8 stopped waiting", async () => {
    vi.mocked(requestNode).mockImplementation(async (_route, _args, waitMs) => {
      now += waitMs ?? 0;

      return { success: false, error: "timed out" };
    });

    await expect(resolveBrowserDevice("Pro-Q 4", deadline)).rejects.toThrow(
      failure,
    );
    expect(requestNode).toHaveBeenCalledWith(
      expect.anything(),
      expect.anything(),
      leftMs,
    );
  });
});
