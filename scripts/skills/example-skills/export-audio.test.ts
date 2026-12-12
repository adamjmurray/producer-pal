// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const SCRIPT = fileURLToPath(
  new URL(
    "../../../examples/skills/ableton-export-audio/export-audio.mjs",
    import.meta.url,
  ),
);

describe("export-audio", () => {
  it.skipIf(process.platform === "darwin")(
    "stops with a clear error off macOS, before touching Live",
    () => {
      const run = spawnSync(
        process.execPath,
        [SCRIPT, "--track", "Bass", "--session", "0"],
        { encoding: "utf8" },
      );

      expect(run.status).toBe(1);
      expect(run.stderr).toContain("Error: macOS only");
      expect(run.stderr).not.toContain("osascript");
    },
  );

  it("still prints its help anywhere", () => {
    const run = spawnSync(process.execPath, [SCRIPT, "--help"], {
      encoding: "utf8",
    });

    expect(run.status).toBe(0);
    expect(run.stdout).toContain("Usage: node export-audio.mjs");
  });
});
