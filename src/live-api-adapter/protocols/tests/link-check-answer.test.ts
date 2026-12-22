// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { beforeEach, describe, expect, it, vi } from "vitest";
import { answerLinkCheck } from "#src/live-api-adapter/protocols/link-check-answer.ts";
import { handleNodeResponse } from "#src/live-api-adapter/protocols/node-request-v8-protocol.ts";
import {
  latestOutletPayload,
  latestOutletRequestId,
} from "#src/live-api-adapter/protocols/tests/v8-protocol-test-helpers.ts";
import { LINK_CHECK_ROUTE } from "#src/shared/max/contracts/link-check-contract.ts";
import { maxError } from "#src/shared/max/v8-max-console.ts";

vi.mock(import("#src/shared/max/v8-max-console.ts"), () => ({
  maxLog: vi.fn(),
  info: vi.fn(),
  emitWarning: vi.fn(),
  maxError: vi.fn(),
}));

describe("answerLinkCheck", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  /**
   * Run the check and answer its request as Node would.
   *
   * @param response - Node's response wrapper
   */
  function answerWith(response: object): void {
    answerLinkCheck();

    expect(latestOutletPayload("node_request")).toStrictEqual({
      route: LINK_CHECK_ROUTE,
      args: {},
    });

    handleNodeResponse(
      latestOutletRequestId("node_request"),
      JSON.stringify(response),
    );
  }

  it("answers the server quietly", async () => {
    answerWith({ success: true, result: {} });

    // A macrotask, so the answer has been fully processed.
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(maxError).not.toHaveBeenCalled();
  });

  it("says so when the answer doesn't get through", async () => {
    answerWith({ success: false, error: "timed out" });

    await vi.waitFor(() => {
      expect(maxError).toHaveBeenCalledWith(
        expect.stringContaining("its answer didn't get through (timed out)"),
      );
    });
  });
});
