// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { mkdirSync } from "node:fs";
import { join } from "node:path";
import Max from "max-api";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { readSampleAudioEnabled } from "../../helpers/config-store/global-settings-store.ts";
import { registerSampleAudioToggle } from "../../helpers/config-store/sample-audio-toggle.ts";
import { useTempConfigDir } from "../config-dir-test-helpers.ts";

const getDir = useTempConfigDir();

/**
 * Register the toggle on a fresh config.
 * @returns The config, and a function that sends what the toggle sends
 */
function setup(): {
  config: { sampleAudioEnabled: boolean };
  toggle: (value: unknown) => void;
} {
  const config = { sampleAudioEnabled: false };

  registerSampleAudioToggle(config);

  const [, toggle] = vi.mocked(Max.addHandler).mock.lastCall as unknown as [
    string,
    (value: unknown) => void,
  ];

  return { config, toggle };
}

describe("the device's Sample Audio toggle", () => {
  beforeEach(() => {
    vi.mocked(Max.outlet).mockClear();
    vi.mocked(Max.post).mockClear();
  });

  it("applies and saves the setting, and shows it on the device", () => {
    const { config, toggle } = setup();

    toggle(1);
    expect(config.sampleAudioEnabled).toBe(true);
    expect(readSampleAudioEnabled()).toBe(true);
    expect(Max.outlet).toHaveBeenLastCalledWith(
      "config",
      "sampleAudioEnabled",
      1,
    );

    toggle(0);
    expect(config.sampleAudioEnabled).toBe(false);
    expect(readSampleAudioEnabled()).toBe(false);
    expect(Max.outlet).toHaveBeenLastCalledWith(
      "config",
      "sampleAudioEnabled",
      0,
    );
  });

  it("flips back when the setting can't be saved", () => {
    const { config, toggle } = setup();

    // A folder in its place can't be read or written.
    mkdirSync(join(getDir(), "settings.json"));
    toggle(1);

    expect(config.sampleAudioEnabled).toBe(false);
    expect(Max.outlet).toHaveBeenLastCalledWith(
      "config",
      "sampleAudioEnabled",
      0,
    );
    expect(Max.post).toHaveBeenCalledWith(
      expect.stringContaining("couldn't save the sample audio setting"),
      "error",
    );
  });
});
