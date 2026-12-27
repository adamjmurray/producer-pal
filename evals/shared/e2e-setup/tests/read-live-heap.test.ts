// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { parseFootprint } from "../read-live-heap.ts";

const OUTPUT = `======
Live [35442]: 64-bit    Footprint: 1229 MB (16384 bytes per page)
======

  Dirty      Clean  Reclaimable    Regions    Category
    ---        ---          ---        ---    ---
 474 MB        0 B       947 MB       1110    Malloc Small
 142 MB        0 B        13 MB        414    App-Specific Tag 16
 1790 KB        0 B          0 B       1014    __DATA_DIRTY
`;

describe("parseFootprint", () => {
  it("reads V8's heap and Live's total", () => {
    expect(parseFootprint(OUTPUT)).toStrictEqual({ v8Mb: 142, liveMb: 1229 });
  });

  it("converts other units to MB", () => {
    const output = OUTPUT.replace("142 MB", "1.5 GB").replace(
      "1229 MB",
      "5120 KB",
    );

    expect(parseFootprint(output)).toStrictEqual({ v8Mb: 1536, liveMb: 5 });
  });

  it("answers null when V8 has no heap", () => {
    expect(parseFootprint("Live [1]: 64-bit    Footprint: 9 MB")).toBeNull();
  });
});
