// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, extname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, it, expect } from "vitest";
import { LICENSE_HEADER } from "../../../config/license-header-lint-plugin.ts";
import { throwOnFileViolations } from "./meta-test-helpers.ts";

const __dirname = dirname(fileURLToPath(import.meta.url));
const rootDir = join(__dirname, "..", "..", "..");

const SOURCE_DIRS = [
  "src",
  "webui/src",
  "evals",
  "e2e",
  "scripts",
  "config",
  "docs/.vitepress",
];

// Dependencies and build output
const EXCLUDED_DIRS = [
  "node_modules",
  "coverage",
  "docs/.vitepress/cache",
  "docs/.vitepress/dist",
];

const EXCLUDED_FILES = [
  "src/notation/barbeat/parser/generated-barbeat-parser.js",
  "src/notation/modulation/parser/generated-modulation-parser.js",
];

const EXPECTED_HEADER = LICENSE_HEADER.split("\n");

function getAllSourceFiles(dir: string, files: string[] = []): string[] {
  let entries: string[];

  try {
    entries = readdirSync(dir);
  } catch {
    return files;
  }

  for (const entry of entries) {
    const fullPath = join(dir, entry);

    if (statSync(fullPath).isDirectory()) {
      if (!EXCLUDED_DIRS.some((excluded) => fullPath.endsWith(excluded))) {
        getAllSourceFiles(fullPath, files);
      }
    } else {
      const ext = extname(entry);

      if ([".ts", ".tsx", ".mjs"].includes(ext)) {
        files.push(fullPath);
      }
    }
  }

  return files;
}

function hasValidLicenseHeader(filePath: string): {
  valid: boolean;
  reason?: string;
} {
  const content = readFileSync(filePath, "utf-8");
  const lines = content.split("\n");

  // Handle shebang - header should come after it
  const startLine = lines[0]?.startsWith("#!") ? 1 : 0;

  for (const [i, expected] of EXPECTED_HEADER.entries()) {
    if (lines[startLine + i] !== expected) {
      return {
        valid: false,
        reason: `Missing "${expected}" at line ${startLine + i + 1}`,
      };
    }
  }

  return { valid: true };
}

describe("License headers", () => {
  const allFiles: string[] = [];

  for (const dir of SOURCE_DIRS) {
    getAllSourceFiles(dir, allFiles);
  }

  // Filter out excluded files
  const sourceFiles = allFiles.filter(
    (f) => !EXCLUDED_FILES.some((excluded) => f.endsWith(excluded)),
  );

  it("should have source files to check", () => {
    expect(sourceFiles.length).toBeGreaterThan(500);
  });

  it("all source files should have SPDX license headers", () => {
    const violations: Array<{ file: string; reason: string }> = [];

    for (const file of sourceFiles) {
      const result = hasValidLicenseHeader(file);

      if (!result.valid) {
        violations.push({
          file: relative(rootDir, file),
          reason: result.reason ?? "Unknown",
        });
      }
    }

    throwOnFileViolations(
      violations,
      `License header violations found (${violations.length} files)`,
      `Expected format:\n${LICENSE_HEADER}`,
    );
    expect(violations).toHaveLength(0);
  });
});

describe("License embedding", () => {
  it("should have the current LICENSE embedded in the Max for Live device", () => {
    const licensePath = "LICENSE";
    const devicePath = "max-for-live-device/Producer_Pal.amxd";

    // Check files exist
    expect(existsSync(licensePath), `${licensePath} not found`).toBe(true);
    expect(existsSync(devicePath), `${devicePath} not found`).toBe(true);

    // Read the license file
    const licenseText = readFileSync(licensePath, "utf8").trim();

    // Read the device file
    const deviceContent = readFileSync(devicePath, "utf8");

    // Convert license text to JSON-escaped format (like what we see in the .amxd)
    const escapedLicense = licenseText
      .replaceAll("\\", "\\\\") // Escape backslashes
      .replaceAll('"', '\\"') // Escape quotes
      .replaceAll("\n", "\\n"); // Convert newlines to \n

    // Check if the escaped license text is in the device
    expect(
      deviceContent,
      `License text not found in ${devicePath}.

Expected to find the contents of ${licensePath} embedded in the Max device.
This suggests the license in the Max patch comment needs to be updated.

To fix (a human must do this):
1. Open the Max for Live device in Max
2. Update the license text in a comment object
3. Freeze the device
4. Run this test again

First few chars of expected license:
${escapedLicense.substring(0, 100)}...

First few chars found in device:
${deviceContent.substring(deviceContent.indexOf('"text"'), 200)}...`,
    ).toContain(escapedLicense);
  });
});
