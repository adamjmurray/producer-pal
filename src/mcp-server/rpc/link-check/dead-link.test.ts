// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import Max from "max-api";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LINK_CHECK_ROUTE } from "#src/shared/max/contracts/link-check-contract.ts";
import { callLiveApi } from "../../max-api-adapter.ts";
import {
  clearNodeRoutes,
  handleNodeRequest,
} from "../node-request-protocol.ts";
import {
  isLinkDown,
  LINK_RECHECK_MS,
  registerLinkCheckRoute,
  startupLinkCheck,
} from "./link-check.ts";

vi.mock(
  import("#src/mcp-server/rpc/remote-script/forwarded/end-undo-step.ts"),
  () => ({ endUndoStep: vi.fn(async () => {}) }),
);

/**
 * @returns The tool calls sent to the device so far
 */
function sentToolCalls(): unknown[][] {
  return vi
    .mocked(Max.outlet)
    .mock.calls.filter(([name]) => name === "mcp_request");
}

describe("a tool call when the device didn't answer at startup", () => {
  beforeEach(async () => {
    vi.useFakeTimers();
    clearNodeRoutes();
    registerLinkCheckRoute();

    const startup = startupLinkCheck(1000);

    await vi.advanceTimersByTimeAsync(1000);
    await startup;
    vi.mocked(Max.outlet).mockClear();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("is refused, unsent, once the device stays silent", async () => {
    expect(isLinkDown()).toBe(true);

    const call = callLiveApi("ppal-read-live-set", {});

    await vi.advanceTimersByTimeAsync(LINK_RECHECK_MS);

    const response = await call;

    expect(response.isError).toBe(true);
    expect(JSON.stringify(response.content)).toContain(
      "Not run: Producer Pal's device isn't answering its server.",
    );
    expect(Max.outlet).toHaveBeenCalledWith("config", "linkCheck", 1);
    expect(sentToolCalls()).toStrictEqual([]);
  });

  it("is sent once the device answers, with no ping after that", async () => {
    void callLiveApi("ppal-read-live-set", {});
    await vi.advanceTimersByTimeAsync(0);
    vi.mocked(Max.outlet).mockClear();
    await handleNodeRequest(
      "id",
      JSON.stringify({ route: LINK_CHECK_ROUTE, args: {} }),
    );
    await vi.advanceTimersByTimeAsync(0);

    expect(isLinkDown()).toBe(false);
    expect(sentToolCalls()).toHaveLength(1);

    vi.mocked(Max.outlet).mockClear();
    void callLiveApi("ppal-read-live-set", {});
    await vi.advanceTimersByTimeAsync(0);

    expect(Max.outlet).not.toHaveBeenCalledWith("config", "linkCheck", 1);
    expect(sentToolCalls()).toHaveLength(1);
  });
});
