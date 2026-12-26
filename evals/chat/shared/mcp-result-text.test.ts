// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";

import {
  mcpResultInjectedBlocks,
  mcpResultText,
  mcpResultWarnings,
} from "./mcp-result-text.ts";

/** A result shaped the way `max-api-adapter.ts` builds one: payload, then warnings. */
const WARNED_RESULT = {
  content: [
    { type: "text", text: '{"id":"track1"}' },
    {
      type: "text",
      text: "WARNING: quantize parameter ignored for audio clip",
    },
    { type: "text", text: "WARNING: no clip at t8/s0" },
  ],
};

describe("mcpResultText", () => {
  it("returns the payload block from a bare content array", () => {
    expect(mcpResultText(WARNED_RESULT.content)).toBe('{"id":"track1"}');
  });

  it("returns the payload block from a whole envelope", () => {
    expect(mcpResultText(WARNED_RESULT)).toBe('{"id":"track1"}');
  });

  it("leaves warnings out, so the payload stays parseable on its own", () => {
    expect(JSON.parse(mcpResultText(WARNED_RESULT))).toStrictEqual({
      id: "track1",
    });
  });

  it("returns '' for values carrying no text blocks", () => {
    expect(mcpResultText(null)).toBe("");
    expect(mcpResultText(undefined)).toBe("");
    expect(mcpResultText({})).toBe("");
    expect(mcpResultText([])).toBe("");
    expect(mcpResultText({ content: [{ type: "image", data: "…" }] })).toBe("");
  });
});

describe("mcpResultWarnings", () => {
  // The bug this pins: every transport recorded only the payload block, so the
  // relayed `console.warn` output — the project's warn-and-skip signal, and what
  // the device scenarios grade acceptance on — vanished from the recorded call.
  // Checks that asked "did the engine take this?" silently answered yes.
  it("returns every relayed WARNING block, in order", () => {
    expect(mcpResultWarnings(WARNED_RESULT)).toStrictEqual([
      "WARNING: quantize parameter ignored for audio clip",
      "WARNING: no clip at t8/s0",
    ]);
  });

  it("reads a bare content array too", () => {
    expect(mcpResultWarnings(WARNED_RESULT.content)).toHaveLength(2);
  });

  it("returns [] when the tool warned about nothing", () => {
    expect(
      mcpResultWarnings({ content: [{ type: "text", text: "ok" }] }),
    ).toStrictEqual([]);
  });

  it("returns [] for values carrying no content", () => {
    expect(mcpResultWarnings(null)).toStrictEqual([]);
    expect(mcpResultWarnings(undefined)).toStrictEqual([]);
    expect(mcpResultWarnings("plain text")).toStrictEqual([]);
    expect(mcpResultWarnings({})).toStrictEqual([]);
  });

  it("ignores non-text blocks and payload text that merely mentions a warning", () => {
    expect(
      mcpResultWarnings({
        content: [
          { type: "text", text: 'notes: "a warning about the mix"' },
          { type: "image", data: "…" },
        ],
      }),
    ).toStrictEqual([]);
  });
});

/** A `ppal-connect` result: payload, injected context, then a warning. */
const CONNECT_RESULT = {
  content: [
    { type: "text", text: '{"connected":true}' },
    { type: "text", text: "# Skills\n…" },
    { type: "text", text: "Ask the user what they are working on." },
    { type: "text", text: "WARNING: no clip at t8/s0" },
  ],
};

describe("mcpResultInjectedBlocks", () => {
  it("returns the context blocks the tool appended after its payload", () => {
    expect(mcpResultInjectedBlocks(CONNECT_RESULT)).toStrictEqual([
      "# Skills\n…",
      "Ask the user what they are working on.",
    ]);
  });

  it("reads a bare content array the same way", () => {
    expect(mcpResultInjectedBlocks(CONNECT_RESULT.content)).toStrictEqual(
      mcpResultInjectedBlocks(CONNECT_RESULT),
    );
  });

  it("leaves out warnings, which are reported on their own", () => {
    expect(mcpResultInjectedBlocks(CONNECT_RESULT)).not.toContain(
      "WARNING: no clip at t8/s0",
    );
  });

  it("never returns the payload, even when nothing follows it", () => {
    expect(mcpResultInjectedBlocks(WARNED_RESULT)).toStrictEqual([]);
    expect(
      mcpResultInjectedBlocks({ content: [{ type: "text", text: "{}" }] }),
    ).toStrictEqual([]);
  });

  it("returns [] for values carrying no text blocks", () => {
    expect(mcpResultInjectedBlocks(null)).toStrictEqual([]);
    expect(mcpResultInjectedBlocks({})).toStrictEqual([]);
    expect(
      mcpResultInjectedBlocks({
        content: [
          { type: "text", text: "{}" },
          { type: "image", data: "…" },
        ],
      }),
    ).toStrictEqual([]);
  });

  it("marks an audio block without its base64", () => {
    expect(
      mcpResultInjectedBlocks([
        { type: "text", text: "{}" },
        { type: "audio", data: "UklGRg==", mimeType: "audio/wav" },
      ]),
    ).toStrictEqual(["[audio/wav block]"]);
  });

  it("drops an empty block, which carries nothing to store", () => {
    expect(
      mcpResultInjectedBlocks({
        content: [
          { type: "text", text: "{}" },
          { type: "text", text: "" },
        ],
      }),
    ).toStrictEqual([]);
  });
});
