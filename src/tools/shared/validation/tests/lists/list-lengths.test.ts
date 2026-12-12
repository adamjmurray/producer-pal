// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import {
  countListEntries,
  countPathEntries,
  requireDestinationPerSource,
  requireSameLength,
  validateListLengths,
} from "#src/tools/shared/validation/lists/list-lengths.ts";

describe("validateListLengths", () => {
  it("takes lists that agree", () => {
    expect(() =>
      validateListLengths([
        { param: "id", value: "t0,t1,t2" },
        { param: "name", value: "A,B,C" },
        { param: "color", value: "#f00,#0f0,#00f" },
      ]),
    ).not.toThrow();
  });

  // One value covers every item, which is the whole point of broadcasting — it
  // can never disagree with a list.
  it("takes a single value beside any list", () => {
    expect(() =>
      validateListLengths([
        { param: "id", value: "t0,t1,t2" },
        { param: "name", value: "Bass" },
        { param: "color", value: null },
      ]),
    ).not.toThrow();
  });

  it("refuses two lists that disagree, naming both counts", () => {
    expect(() =>
      validateListLengths([
        { param: "id", value: "t0,t1,t2" },
        { param: "name", value: "A,B" },
      ]),
    ).toThrow("id names 3 entries but name names 2 entries.");
  });

  // The mismatch is reported against the first list in the call, so the same
  // call always names the same two params however many lists it carries.
  it("reports the first list against the one that disagrees", () => {
    expect(() =>
      validateListLengths([
        { param: "id", value: "t0,t1" },
        { param: "name", value: "A,B" },
        { param: "color", value: "#f00,#0f0,#00f" },
      ]),
    ).toThrow("id names 2 entries but color names 3 entries.");
  });

  // The trailing comma is dropped before the counts are compared, the same way
  // both splitters drop it — so it can neither cause nor hide a mismatch.
  it("does not count a trailing comma", () => {
    expect(() =>
      validateListLengths([
        { param: "id", value: "t0,t1" },
        { param: "name", value: "A,B," },
      ]),
    ).not.toThrow();

    expect(() =>
      validateListLengths([
        { param: "id", value: "t0,t1,t2" },
        { param: "name", value: "A,B," },
      ]),
    ).toThrow("id names 3 entries but name names 2 entries.");
  });

  // A hole is still an entry for counting. It is refused when the list is
  // split, which is after this check, so the count has to stand here.
  it("counts an empty entry", () => {
    expect(() =>
      validateListLengths([
        { param: "id", value: "t0,t1,t2" },
        { param: "name", value: "A,,C" },
      ]),
    ).not.toThrow();
  });

  it("takes a call with nothing to compare", () => {
    expect(() =>
      validateListLengths([
        { param: "id", value: "t0" },
        { param: "name", value: undefined },
      ]),
    ).not.toThrow();
  });

  // update-clip's id and path name different clips and add up, so its target
  // count arrives worked out rather than as a param to split.
  it("takes a count worked out elsewhere", () => {
    expect(() =>
      validateListLengths([
        { param: "id and path", count: 4 },
        { param: "name", value: "A,B,C" },
      ]),
    ).toThrow("id and path names 4 entries but name names 3 entries.");
  });

  // One target reads every value whole, commas and all.
  it.each([
    ["a counted target", { param: "id", count: 1 }],
    ["a target value", { param: "path", value: "t0", target: true }],
  ])("compares nothing with %s naming one entry", (_, target) => {
    expect(() =>
      validateListLengths([
        target,
        { param: "name", value: "Bass, Sub" },
        { param: "outputRoutingType", value: "Low, End, Bus" },
      ]),
    ).not.toThrow();
  });

  it("still compares when a one-entry target is a list", () => {
    expect(() =>
      validateListLengths([
        { param: "path", value: "t0,", target: true },
        { param: "name", value: "A,B" },
      ]),
    ).toThrow("path names 1 entry but name names 2 entries.");
  });
});

describe("the comma hint", () => {
  const HINT = "write it as \\,";

  it("teaches \\, when a value list is the one that disagrees", () => {
    expect(() =>
      validateListLengths([
        { param: "path", count: 2 },
        { param: "name", value: "Keys, Wet,Pad, Dry" },
      ]),
    ).toThrow(
      "path names 2 entries but name names 4 entries. Comma-separated " +
        "params must name the same number of entries, or one value that " +
        `covers them all. To keep a comma inside a value, ${HINT}`,
    );
  });

  it("teaches it when the value list comes first", () => {
    expect(() =>
      validateListLengths([
        { param: "name", value: "A,B,C" },
        { param: "path", count: 2 },
      ]),
    ).toThrow(HINT);
  });

  // A position list can hold a locator name, which is where a comma gets meant
  // as text.
  it("teaches \\, when a position list names a locator", () => {
    expect(() =>
      validateListLengths([
        {
          param: "arrangementStart",
          value: "loc:Verse, part 2,loc:Drop,3|1",
          target: true,
        },
        { param: "name", value: "A,B" },
      ]),
    ).toThrow(HINT);
  });

  // Plain id and position lists have no text to hold a comma, and a path has
  // its own bracket rule, so `\,` wouldn't help them.
  it.each([
    [
      "two target lists",
      [
        { param: "path", value: "t0,t1", target: true },
        { param: "arrangementStart", value: "1|1,2|1,3|1", target: true },
      ],
    ],
    [
      "a path and a count",
      [
        { param: "toPath", value: "t0[1|1],t1[1|1]", isPath: true },
        { param: "id", count: 3 },
      ],
    ],
  ])("is left off for %s", (_, args) => {
    expect(() => validateListLengths(args)).toThrow(
      expect.objectContaining({
        message: expect.not.stringContaining(HINT) as unknown,
      }),
    );
  });

  it("is left off requireSameLength, whose lists are paths and positions", () => {
    expect(() =>
      requireSameLength(
        { param: "toPath", count: 2 },
        { param: "arrangementStart", count: 3 },
      ),
    ).toThrow(
      expect.objectContaining({
        message: expect.not.stringContaining(HINT) as unknown,
      }),
    );
  });
});

describe("requireSameLength", () => {
  it("takes counts that agree", () => {
    expect(() =>
      requireSameLength(
        { param: "toPath", count: 3 },
        { param: "arrangementStart", count: 3 },
      ),
    ).not.toThrow();
  });

  it("takes a single value on either side", () => {
    expect(() =>
      requireSameLength(
        { param: "toPath", count: 1 },
        { param: "arrangementStart", count: 3 },
      ),
    ).not.toThrow();

    expect(() =>
      requireSameLength(
        { param: "toPath", count: 3 },
        { param: "arrangementStart", count: 1 },
      ),
    ).not.toThrow();
  });

  it("refuses two lists that disagree", () => {
    expect(() =>
      requireSameLength(
        { param: "toPath", count: 2 },
        { param: "arrangementStart", count: 3 },
      ),
    ).toThrow("toPath names 2 entries but arrangementStart names 3 entries.");
  });
});

describe("requireDestinationPerSource", () => {
  it("takes one destination per source", () => {
    expect(() =>
      requireDestinationPerSource(
        { param: "toPath", count: 3 },
        { param: "id", count: 3 },
      ),
    ).not.toThrow();
  });

  // A destination holds one object, so a lone one never broadcasts the way a
  // name does — that is the whole difference from requireSameLength.
  it("refuses a lone destination for several sources", () => {
    expect(() =>
      requireDestinationPerSource(
        { param: "toPath", count: 1 },
        { param: "id/path", count: 2 },
      ),
    ).toThrow(
      "toPath names 1 destination but id/path names 2 sources. A destination " +
        "holds one object, so toPath must name one per source, in order.",
    );
  });

  it("refuses a few destinations per source", () => {
    expect(() =>
      requireDestinationPerSource(
        { param: "toPath", count: 6 },
        { param: "id", count: 3 },
      ),
    ).toThrow("toPath names 6 destinations but id names 3 sources.");
  });

  it("names what the sources are, and adds a hint", () => {
    expect(() =>
      requireDestinationPerSource(
        { param: "toSlot", count: 1 },
        { param: "the call", count: 2, noun: "clip" },
        "Try again.",
      ),
    ).toThrow(
      "toSlot names 1 destination but the call names 2 clips. A destination " +
        "holds one object, so toSlot must name one per clip, in order. Try again.",
    );
  });
});

describe("countListEntries", () => {
  it("counts entries, dropping one trailing comma", () => {
    expect(countListEntries("a,b,c")).toBe(3);
    expect(countListEntries("a,b,")).toBe(2);
    expect(countListEntries("a")).toBe(1);
  });

  it("doesn't split a value list at an escaped comma", () => {
    expect(() =>
      validateListLengths([
        { param: "path", value: "t0/s0,t0/s1", target: true },
        { param: "sampleFile", value: "/kick\\, hard.wav" },
      ]),
    ).not.toThrow();
  });

  // A locator name can hold a comma, so a target list splits like a value list.
  it("counts a target list by its unescaped commas", () => {
    expect(countListEntries("loc:Verse\\, part 2,loc:Drop")).toBe(2);
    expect(() =>
      validateListLengths([
        {
          param: "arrangementStart",
          value: "loc:Verse\\, part 2,loc:Drop",
          target: true,
        },
        { param: "name", value: "A,B,C" },
      ]),
    ).toThrow("arrangementStart names 2 entries but name names 3 entries");
  });

  it("counts an unset or blank value as none", () => {
    expect(countListEntries(null)).toBe(0);
    expect(countListEntries(undefined)).toBe(0);
    expect(countListEntries("")).toBe(0);
    expect(countListEntries("  ")).toBe(0);
  });
});

describe("counting a path list", () => {
  // The one lexing rule: a `[...]` coordinate holds song positions, and a
  // locator name is user-typed. Counting it naively would call one destination
  // two and refuse the call for a mismatch that isn't there.
  it("counts entries at bracket depth 0", () => {
    expect(() =>
      validateListLengths([
        { param: "toPath", value: "t0[loc:Verse, pt 2]", isPath: true },
        { param: "name", value: "one" },
      ]),
    ).not.toThrow();
  });

  it("still catches a real mismatch across a coordinate", () => {
    expect(() =>
      validateListLengths([
        { param: "toPath", value: "t0[loc:A, B],t1[9|1]", isPath: true },
        { param: "name", value: "one,two,three" },
      ]),
    ).toThrow("toPath names 2 entries but name names 3 entries");
  });
});

const SAME_NUMBER =
  "Comma-separated params must name the same number of entries, or one value that covers them all.";
const ESCAPE_HINT = " To keep a comma inside a value, write it as \\,";

describe("validateListLengths text", () => {
  it("says no more than the mismatch for lists that can't hold a comma in a value", () => {
    expect(() =>
      validateListLengths([
        { param: "id", count: 2, target: true },
        { param: "path", count: 3 },
      ]),
    ).toThrow(
      new Error(`id names 2 entries but path names 3 entries. ${SAME_NUMBER}`),
    );
  });

  it("hints at escaping a comma for a value list that was split", () => {
    expect(() =>
      validateListLengths([
        { param: "id", value: "t0,t1,t2" },
        { param: "name", value: "A,B" },
      ]),
    ).toThrow(
      new Error(
        `id names 3 entries but name names 2 entries. ${SAME_NUMBER}${ESCAPE_HINT}`,
      ),
    );
  });

  describe("for target lists", () => {
    it("hints when one entry is a locator, which can hold a comma in its name", () => {
      expect(() =>
        validateListLengths([
          { param: "id", value: "1,2,3", target: true },
          { param: "position", value: "2|1, loc:Verse", target: true },
        ]),
      ).toThrow(
        new Error(
          `id names 3 entries but position names 2 entries. ${SAME_NUMBER}${ESCAPE_HINT}`,
        ),
      );
    });

    it("says no more than the mismatch when no entry is a locator", () => {
      expect(() =>
        validateListLengths([
          { param: "id", value: "1,2,3", target: true },
          { param: "position", value: "1|1,2|1", target: true },
        ]),
      ).toThrow(
        new Error(
          `id names 3 entries but position names 2 entries. ${SAME_NUMBER}`,
        ),
      );
    });
  });
});

describe("requireSameLength text", () => {
  it("names both params and counts", () => {
    expect(() =>
      requireSameLength(
        { param: "ids", count: 2 },
        { param: "names", count: 3 },
      ),
    ).toThrow(
      new Error(
        `ids names 2 entries but names names 3 entries. ${SAME_NUMBER}`,
      ),
    );
  });
});

describe("requireDestinationPerSource text", () => {
  const destinations = { param: "toPath", count: 1 };
  const sources = { param: "id", count: 3 };
  const mismatch =
    "toPath names 1 destination but id names 3 sources. A destination holds one object, so toPath must name one per source, in order.";

  it("says only the mismatch when it has no hint", () => {
    expect(() => requireDestinationPerSource(destinations, sources)).toThrow(
      new Error(mismatch),
    );
  });

  it("adds the hint after the mismatch", () => {
    expect(() =>
      requireDestinationPerSource(destinations, sources, "Name three."),
    ).toThrow(new Error(`${mismatch} Name three.`));
  });
});

describe("counting list entries", () => {
  it("drops a trailing comma, even one followed by blanks", () => {
    expect(countListEntries("A, B,")).toBe(2);
    expect(countListEntries("A, B, ")).toBe(2);
    expect(countPathEntries("t0, t1,  ")).toBe(2);
  });

  it("counts a blank or missing value as none", () => {
    expect(countListEntries("  ")).toBe(0);
    expect(countListEntries(null)).toBe(0);
    expect(countPathEntries("")).toBe(0);
  });
});
