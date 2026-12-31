// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { existsSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import Max from "max-api";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import {
  blockedPluginParams,
  loadBlockedPluginParams,
} from "../../helpers/request-overrides/blocked-plugin-params.ts";
import { useTempConfigDir } from "../config-dir-test-helpers.ts";

const getDir = useTempConfigDir();

/**
 * Write settings.json and load the list from it.
 * @param value - The setting's value in the file
 * @returns The list in effect
 */
function load(value: unknown): readonly string[] {
  writeFileSync(
    join(getDir(), "settings.json"),
    JSON.stringify({ blockedPluginParams: value }),
  );
  loadBlockedPluginParams();

  return blockedPluginParams();
}

/** @returns The warnings sent to the Max console */
function warnings(): string[] {
  return vi
    .mocked(Max.post)
    .mock.calls.filter(([, level]) => (level as unknown) === "warn")
    .map(([message]) => message as string);
}

describe("blocked plug-in params", () => {
  beforeEach(() => {
    vi.mocked(Max.post).mockClear();
  });

  // The file is gone by now, so this puts the default back.
  afterAll(loadBlockedPluginParams);

  it("blocks presets with no settings file, and doesn't write one", () => {
    loadBlockedPluginParams();

    expect(blockedPluginParams()).toStrictEqual(["preset"]);
    expect(existsSync(join(getDir(), "settings.json"))).toBe(false);
    expect(warnings()).toStrictEqual([]);
  });

  it.each([[["preset", "randomize"]], [[]]])("uses the list %j", (list) => {
    expect(load(list)).toStrictEqual(list);
    expect(warnings()).toStrictEqual([]);
  });

  // A blank entry would match every param.
  it.each([["preset"], [null], [[1]], [["macro", " "]]])(
    "keeps the default and warns for %j",
    (value) => {
      expect(load(value)).toStrictEqual(["preset"]);
      expect(warnings()).toStrictEqual([
        expect.stringContaining(
          `Ignored blockedPluginParams in settings.json: ${JSON.stringify(value)} ` +
            'isn\'t a list of names. Using ["preset"].',
        ),
      ]);
    },
  );
});
