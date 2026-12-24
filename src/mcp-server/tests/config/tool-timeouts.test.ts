// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import Max from "max-api";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import {
  CLIENT_TOOL_TIMEOUT_MS,
  DEFAULT_MCP_TIMEOUT_MS,
  MAX_TIMEOUT_MS,
  MCP_CLIENT_LIMIT_MS,
} from "#src/shared/config.ts";
import { updateGlobalSettings } from "../../helpers/config-store/global-settings-store.ts";
import {
  loadToolTimeouts,
  toolTimeouts,
} from "../../helpers/request-overrides/tool-timeouts.ts";
import { useTempConfigDir } from "../config-dir-test-helpers.ts";

const getDir = useTempConfigDir();
const DEFAULTS = { mcpMs: 58_000, builtInMs: 120_000 };

/**
 * Write settings.json and load the timeouts from it.
 * @param settings - The file's contents
 * @returns The timeouts in effect
 */
function load(settings: Record<string, unknown>): typeof DEFAULTS {
  writeFileSync(join(getDir(), "settings.json"), JSON.stringify(settings));
  loadToolTimeouts();

  return toolTimeouts();
}

/** @returns The warnings sent to the Max console */
function warnings(): string[] {
  return vi
    .mocked(Max.post)
    .mock.calls.filter(([, level]) => (level as unknown) === "warn")
    .map(([message]) => message as string);
}

describe("tool timeouts", () => {
  beforeEach(() => {
    vi.mocked(Max.post).mockClear();
  });

  // The file is gone by now, so this puts the defaults back.
  afterAll(loadToolTimeouts);

  it("uses the defaults with no settings file", () => {
    loadToolTimeouts();

    expect(toolTimeouts()).toStrictEqual(DEFAULTS);
    expect(warnings()).toStrictEqual([]);
  });

  it("reads each setting, in seconds", () => {
    expect(
      load({ mcpTimeoutSeconds: 30, builtInTimeoutSeconds: 90.5 }),
    ).toStrictEqual({ mcpMs: 30_000, builtInMs: 90_500 });
    expect(load({ builtInTimeoutSeconds: 10 })).toStrictEqual({
      ...DEFAULTS,
      builtInMs: 10_000,
    });
    expect(warnings()).toStrictEqual([]);
  });

  it("caps both at 120 seconds and says so", () => {
    expect(
      load({ mcpTimeoutSeconds: 121, builtInTimeoutSeconds: 90_000 }),
    ).toStrictEqual({ mcpMs: 120_000, builtInMs: 120_000 });
    expect(warnings()).toStrictEqual([
      expect.stringContaining("mcpTimeoutSeconds in settings.json is 121"),
      expect.stringContaining("builtInTimeoutSeconds in settings.json is 9"),
      expect.stringContaining("most MCP clients give up after 60s"),
    ]);
  });

  it.each([0, -5, 0.5, "90", null, true])(
    "falls back to the default on %j and says so",
    (value) => {
      expect(
        load({ mcpTimeoutSeconds: value, builtInTimeoutSeconds: value }),
      ).toStrictEqual(DEFAULTS);
      expect(warnings()).toStrictEqual([
        expect.stringContaining("Ignored mcpTimeoutSeconds"),
        expect.stringContaining("Ignored builtInTimeoutSeconds"),
      ]);
    },
  );

  it("warns when the MCP timeout is above 60 seconds", () => {
    load({ mcpTimeoutSeconds: 60 });
    expect(warnings()).toStrictEqual([]);

    load({ mcpTimeoutSeconds: 61 });
    expect(warnings()).toStrictEqual([
      expect.stringContaining("mcpTimeoutSeconds is 61"),
    ]);
  });

  it("never warns about a long built-in timeout", () => {
    load({ builtInTimeoutSeconds: 120 });

    expect(warnings()).toStrictEqual([]);
  });

  it("keeps the settings when another one is saved", () => {
    load({ mcpTimeoutSeconds: 30 });
    updateGlobalSettings({ autoUpdateCheck: false });

    expect(
      JSON.parse(readFileSync(join(getDir(), "settings.json"), "utf8")),
    ).toStrictEqual({ mcpTimeoutSeconds: 30, autoUpdateCheck: false });
  });

  it("answers before each kind of client gives up", () => {
    expect(DEFAULT_MCP_TIMEOUT_MS).toBeLessThan(MCP_CLIENT_LIMIT_MS);
    expect(CLIENT_TOOL_TIMEOUT_MS).toBeGreaterThan(MAX_TIMEOUT_MS);
  });
});
