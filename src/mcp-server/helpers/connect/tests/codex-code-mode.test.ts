// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { isCodexCodeModeCall } from "../codex-code-mode.ts";

const CODEX_META = { "x-codex-turn-metadata": { model: "gpt-6-luna" } };

/**
 * @param meta - The call's _meta
 * @returns A tools/call body carrying it
 */
function callBody(meta: unknown): unknown {
  return {
    method: "tools/call",
    params: { name: "ppal-connect", _meta: meta },
  };
}

describe("isCodexCodeModeCall", () => {
  it.each([
    [
      "a Codex code-mode call",
      callBody({ ...CODEX_META, callId: "exec-5f36" }),
      true,
    ],
    [
      "a direct Codex call",
      callBody({ ...CODEX_META, callId: "call_41b2" }),
      false,
    ],
    [
      "an exec- id without Codex's metadata",
      callBody({ callId: "exec-1" }),
      false,
    ],
    ["Codex's metadata without a call id", callBody(CODEX_META), false],
    ["a call with no _meta", { params: { name: "ppal-connect" } }, false],
    ["a body that isn't a request", undefined, false],
  ])("reports %s", (_label, body, expected) => {
    expect(isCodexCodeModeCall(body)).toBe(expected);
  });
});
