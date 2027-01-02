// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { releaseNotes } from "./release-notes.ts";

describe("releaseNotes", () => {
  it.each(["2.7.1-rc1", "2.7.1"])("links the %s files", (version) => {
    const notes = releaseNotes(version);
    const base = `https://github.com/adamjmurray/producer-pal/releases/download/v${version}`;

    expect(notes).toMatch(/^## Downloads\n/);
    expect(notes).toContain(
      `[Claude Desktop extension](${base}/Producer_Pal.mcpb)`,
    );
    expect(notes).toContain(
      `[ChatGPT desktop app plugin](${base}/producer-pal-codex.zip)`,
    );
    expect(notes).toContain(`[Max for Live device](${base}/Producer_Pal.amxd)`);
    expect(notes).not.toContain(".tgz");
  });

  it("calls only a candidate a test build", () => {
    expect(releaseNotes("2.7.1-rc1")).toContain("This is a test build");
    expect(releaseNotes("2.7.1")).not.toContain("test build");
  });
});
