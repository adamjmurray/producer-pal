// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { MCPB_FILENAME } from "./packaged-mcpb.ts";
import { PORTAL_FILENAME } from "./packaged-portals.ts";
import { checkPackagedRelease } from "./packaged-release.ts";

let rootDir: string;

beforeEach(() => {
  rootDir = mkdtempSync(join(tmpdir(), "ppal-packaged-release-"));

  for (const dir of ["release", "claude-desktop-extension", "npm"]) {
    mkdirSync(join(rootDir, dir));
  }

  writeFileSync(
    join(rootDir, "release/build-info.json"),
    JSON.stringify({ version: "2.5.0", commit: "abc1234" }),
  );
});

afterEach(() => {
  rmSync(rootDir, { recursive: true, force: true });
});

const check = (head = "abc1234"): string | undefined =>
  checkPackagedRelease({
    rootDir,
    version: "2.5.0",
    checkout: { head, treeClean: true },
  })?.join("\n");

const write = (path: string): void =>
  writeFileSync(join(rootDir, path), "body");

describe("checkPackagedRelease", () => {
  it("names the first thing missing, and accepts a finished package", () => {
    expect(check("def5678")).toContain("HEAD is def5678");
    expect(check()).toContain(`${MCPB_FILENAME} not found`);

    write(`release/${MCPB_FILENAME}`);
    expect(check()).toContain(`${PORTAL_FILENAME} not found`);

    write(`claude-desktop-extension/${PORTAL_FILENAME}`);
    write(`npm/${PORTAL_FILENAME}`);
    expect(check()).toBeUndefined();
  });
});
