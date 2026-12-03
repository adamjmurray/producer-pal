// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { distinctPlugins } from "../../../../query/plugins/distinct-plugins.ts";

const A = { dev_identifier: "device:vst3:instr:a", path: "/B/A.vst3" };
const A2 = { dev_identifier: "device:vst3:instr:a", path: "/A/A.vst3" };
const HERE = {
  dev_identifier: "device:vst3:instr:a",
  path: import.meta.filename,
};
const B = { dev_identifier: "device:vst3:instr:b", path: "/B/B.vst3" };

describe("distinctPlugins", () => {
  it("keeps the same copy whatever the row order", () => {
    expect(distinctPlugins([A, B, A2])).toStrictEqual([B, A2]);
    expect(distinctPlugins([A2, B, A])).toStrictEqual([A2, B]);
  });

  it("prefers a copy whose file is there over sort order", () => {
    expect(distinctPlugins([A2, HERE])).toStrictEqual([HERE]);
    expect(distinctPlugins([HERE, A2])).toStrictEqual([HERE]);
  });

  it("puts a copy with no path last", () => {
    const pathless = { dev_identifier: A.dev_identifier, path: null };

    expect(distinctPlugins([pathless, A])).toStrictEqual([A]);
    expect(distinctPlugins([A, pathless])).toStrictEqual([A]);
  });

  it("keeps every row without an identifier", () => {
    const none = { dev_identifier: null, path: null };
    const other = { dev_identifier: null, path: "/X.vst3" };

    expect(distinctPlugins([none, other])).toStrictEqual([none, other]);
  });
});
