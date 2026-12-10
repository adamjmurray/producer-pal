// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  configDir,
  readConfigMarkdown,
  writeConfigMarkdown,
} from "../../helpers/config-store/config-markdown-store.ts";
import { updateGlobalSettings } from "../../helpers/config-store/global-settings-store.ts";
import {
  scratchConfigDir,
  setScratchConfigDir,
} from "../../helpers/config-store/scratch-config-dir.ts";
import { useTempConfigDir } from "../config-dir-test-helpers.ts";

describe("scratch config folder", () => {
  const home = useTempConfigDir();

  afterEach(() => {
    setScratchConfigDir(false);
  });

  it("is off by default", () => {
    expect(scratchConfigDir()).toBeNull();
    expect(configDir()).toBe(home());
  });

  it("starts empty and keeps user content out of the real folder", () => {
    writeConfigMarkdown("context.md", "the user's own");
    setScratchConfigDir(true);

    const scratch = scratchConfigDir() as string;

    expect(configDir()).toBe(scratch);
    expect(readdirSync(scratch)).toStrictEqual([]);
    expect(readConfigMarkdown("context.md")).toBe("");

    writeConfigMarkdown("context.md", "from an eval");

    expect(readFileSync(join(scratch, "context.md"), "utf8")).toBe(
      "from an eval",
    );
    expect(readFileSync(join(home(), "context.md"), "utf8")).toBe(
      "the user's own",
    );
  });

  it("keeps machine settings in the real folder", () => {
    setScratchConfigDir(true);
    updateGlobalSettings({ autoUpdateCheck: false });

    expect(existsSync(join(home(), "settings.json"))).toBe(true);
    expect(
      existsSync(join(scratchConfigDir() as string, "settings.json")),
    ).toBe(false);
  });

  it("deletes the old folder when switched on again or off", () => {
    setScratchConfigDir(true);
    const first = scratchConfigDir() as string;

    writeConfigMarkdown("context.md", "scenario 1");
    setScratchConfigDir(true);
    const second = scratchConfigDir() as string;

    expect(second).not.toBe(first);
    expect(existsSync(first)).toBe(false);
    expect(readConfigMarkdown("context.md")).toBe("");

    setScratchConfigDir(false);

    expect(existsSync(second)).toBe(false);
    expect(configDir()).toBe(home());
  });
});
