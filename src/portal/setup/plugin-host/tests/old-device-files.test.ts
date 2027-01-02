// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  ANALYZER_NAME,
  OLD_ANALYZER_NAME,
} from "#src/tools/device/placement/analyzer-device-name.ts";
import { findOldDeviceFiles } from "../old-device-files.ts";
import {
  installPluginHostParts,
  pluginHostStates,
} from "../plugin-host-part.ts";
import {
  OLD_DEVICE_FILES,
  PLUGIN_HOST_WRAPPERS,
  pluginHostPath,
} from "../plugin-host-wrappers.ts";

let library: string;

beforeEach(() => {
  library = mkdtempSync(join(tmpdir(), "old-device-files-"));
});

afterEach(() => {
  rmSync(library, { recursive: true, force: true });
});

/** @returns Where 2.7.0 put the analyzer, with a file there */
function putOldAnalyzer(): string {
  const path = join(
    library,
    "Presets/Audio Effects/Max Audio Effect/PPal Listener.amxd",
  );

  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, "2.7.0");

  return path;
}

describe("the old file table", () => {
  it("names the analyzer's old file, as the tools know it", () => {
    expect(
      OLD_DEVICE_FILES.map(({ fileName, replacedBy }) => [
        fileName,
        replacedBy,
      ]),
    ).toStrictEqual([[`${OLD_ANALYZER_NAME}.amxd`, ANALYZER_NAME]]);
  });

  it("names a replacement this build installs, never a file it still does", () => {
    const names: string[] = PLUGIN_HOST_WRAPPERS.map(({ name }) => name);
    const paths = PLUGIN_HOST_WRAPPERS.map((w) => pluginHostPath("/lib", w));

    for (const old of OLD_DEVICE_FILES) {
      expect(names).toContain(old.replacedBy);
      expect(paths).not.toContain(pluginHostPath("/lib", old));
    }
  });
});

describe("findOldDeviceFiles", () => {
  it("finds an old file, and says what replaced it", () => {
    const path = putOldAnalyzer();

    expect(findOldDeviceFiles(library)).toStrictEqual([
      { fileName: "PPal Listener.amxd", path, replacedBy: "PPal Analyzer" },
    ]);
  });

  it("finds none in a clean library, or without one", () => {
    expect(findOldDeviceFiles(library)).toStrictEqual([]);
    expect(findOldDeviceFiles(null)).toStrictEqual([]);
  });
});

describe("an install beside an old file", () => {
  it("leaves the file, and doesn't count it", () => {
    const path = putOldAnalyzer();

    // The old file doesn't stand in for the new one.
    expect(pluginHostStates(library)?.at(-1)).toStrictEqual(
      expect.objectContaining({ name: "PPal Analyzer", state: "missing" }),
    );

    const parts = installPluginHostParts(library);

    expect(parts.map(({ name }) => name)).not.toContain("PPal Listener");
    expect(existsSync(path)).toBe(true);
    expect(
      pluginHostStates(library)?.every(({ state }) => state === "current"),
    ).toBe(true);
  });
});
