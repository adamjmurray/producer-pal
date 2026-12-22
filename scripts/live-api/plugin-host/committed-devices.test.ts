// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const projectRoot = join(import.meta.dirname, "../../..");

// Edited by hand in Max, so there is no source to build it from.
const HAND_MADE = ["max-for-live-device/Producer_Pal.amxd"];

describe("committed .amxd devices", () => {
  it("commits no device that is built from code", () => {
    const tracked = execFileSync("git", ["ls-files", "-z", "*.amxd"], {
      cwd: projectRoot,
      encoding: "utf8",
    })
      .split("\0")
      .filter((file) => file !== "");

    expect(
      tracked,
      "A device built from code is gitignored and built by `npm run plugin-host:build`: commit its source, and a .maxpat template for any hand-made part of the patch",
    ).toStrictEqual(HAND_MADE);
  });
});
