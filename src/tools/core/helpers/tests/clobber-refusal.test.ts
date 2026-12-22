// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { clobberRefusal } from "../project-context-operations.ts";

/**
 * @param existing - The document as it stands
 * @param incoming - The content the write attempts
 * @returns The refusal message, or null when the write may proceed
 */
function refusal(existing: string, incoming: string): string | null {
  return clobberRefusal("project", existing, incoming);
}

describe("clobberRefusal message", () => {
  it("counts the body lines it would lose and quotes the first, trimmed", () => {
    const existing =
      "# Notes\n\n   - Genre: deep house.  \n\n- Drop at bar 33.\n";

    expect(refusal(existing, "- Key: A minor.")).toBe(
      'write refused for scope "project": nothing was written. Your content ' +
        'kept none of the existing document (2 line(s) would be lost, starting with "- Genre: deep house."). ' +
        "Read the document, then re-send the write with its content plus your " +
        "addition. If the user really asked to replace the whole thing, pass " +
        "force:true — ask them first if you haven't.",
    );
  });

  it("names the scope it was given", () => {
    expect(
      clobberRefusal("global", "Genre: deep house.", "Key: A minor."),
    ).toMatch(/^write refused for scope "global": /);
  });

  it("counts the headings when a document is nothing but headings", () => {
    expect(refusal("# Genres\n\n# Artists", "- Key: A minor.")).toContain(
      '(2 line(s) would be lost, starting with "# Genres")',
    );
  });
});

describe("clobberRefusal what may vouch", () => {
  it("lets a whitespace-only write clear the document", () => {
    expect(refusal("Genre: deep house.", "  \n \t")).toBeNull();
  });

  it("does not let a heading vouch while body text sits under it", () => {
    expect(
      refusal(
        "# Project Context\n- Genre: deep house.",
        "# Project Context\n- Key: A minor.",
      ),
    ).not.toBeNull();
  });

  it("lets a long heading vouch when it is all the document has", () => {
    expect(
      refusal("# Project Context", "# Project Context\n- Key: A minor."),
    ).toBeNull();
    expect(refusal("# Project Context", "- Key: A minor.")).not.toBeNull();
  });

  it("keeps a short line from vouching while a longer one is there to test", () => {
    const existing = "Genre: deep house.\n- A min";

    expect(refusal(existing, "- A min\n- Key: C major")).not.toBeNull();
    expect(refusal(existing, "- Genre: deep house.")).toBeNull();
  });

  it("counts eight letters and digits as enough to vouch, and seven as not", () => {
    const eight = "abcd efgh\n- A min";

    expect(refusal(eight, "- A min")).not.toBeNull();
    expect(refusal(eight, "abcd efgh")).toBeNull();
    // Seven alphanumerics is under the floor, so every line may vouch instead.
    expect(refusal("abcd efg\n- A min", "- A min")).toBeNull();
  });
});

describe("clobberRefusal line normalization", () => {
  it.each([
    ["a two-digit list number", "10. Genre: deep house", "Genre: deep house"],
    ["a numbered bracket", "2) Genre: deep house", "Genre: deep house"],
    ["a blockquote", "> Genre: deep house", "Genre: deep house"],
    ["repeated spaces", "Genre: deep house", "Genre:   deep   house"],
    [
      "a run of closing punctuation",
      "Genre: deep house...",
      "Genre: deep house",
    ],
    [
      "a space before the closing period",
      "Genre: deep house .",
      "Genre: deep house",
    ],
  ])("reads %s as the same line", (_, existing, incoming) => {
    expect(refusal(existing, incoming)).toBeNull();
  });

  it.each([
    ["a dash inside a line", "kick - snare pattern", "kick snare pattern"],
    ["a colon inside a line", "Genre: deep house", "Genre deep house"],
    [
      "the spaces between words",
      "deep house is the genre",
      "deephouse is the genre",
    ],
  ])("does not read %s as dropped", (_, existing, incoming) => {
    expect(refusal(existing, incoming)).not.toBeNull();
  });
});
