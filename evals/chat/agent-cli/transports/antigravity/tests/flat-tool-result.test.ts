// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { splitFlatToolResult } from "../flat-tool-result.ts";

describe("splitFlatToolResult", () => {
  it("returns a lone payload as the result", () => {
    expect(splitFlatToolResult('{"id":"9","name":"1"}')).toStrictEqual({
      result: '{"id":"9","name":"1"}',
    });
  });

  it("splits warnings and appended context off a structured payload", () => {
    const text = [
      '{connected:true,liveSet:{name:"x"}}',
      "remoteScript: running",
      "WARNING: first",
      "# Skills",
      "",
      "more",
      "WARNING: second",
    ].join("\n");

    expect(splitFlatToolResult(text)).toStrictEqual({
      result: '{connected:true,liveSet:{name:"x"}}',
      warnings: ["WARNING: first", "WARNING: second"],
      injectedBlocks: ["remoteScript: running\n# Skills\n\nmore"],
    });
  });

  it("keeps a multi-line text payload whole up to the first warning", () => {
    expect(
      splitFlatToolResult("Error: no such scene\nit was s9\nWARNING: fallback"),
    ).toStrictEqual({
      result: "Error: no such scene\nit was s9",
      warnings: ["WARNING: fallback"],
    });
  });

  it("keeps a text payload with no warning whole", () => {
    expect(splitFlatToolResult("line one\nline two")).toStrictEqual({
      result: "line one\nline two",
    });
  });
});
