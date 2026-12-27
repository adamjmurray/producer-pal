// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { existsSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { hasVst3 } from "./has-vst3.ts";

vi.mock(import("node:fs"), async (importOriginal) => ({
  ...(await importOriginal()),
  existsSync: vi.fn(),
}));

const realPlatform = process.platform;

/**
 * Pretend to be on an OS that has only one plug-in file.
 * @param platform - The OS
 * @param installed - The end of the installed file's path, with forward slashes
 */
function onPlatform(platform: NodeJS.Platform, installed: string): void {
  Object.defineProperty(process, "platform", { value: platform });
  vi.mocked(existsSync).mockImplementation((path) =>
    String(path).replaceAll("\\", "/").endsWith(installed),
  );
}

describe("hasVst3", () => {
  beforeEach(() => {
    vi.stubEnv("CommonProgramFiles", "C:/Program Files/Common Files");
    vi.stubEnv("LOCALAPPDATA", "C:/Users/me/AppData/Local");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    Object.defineProperty(process, "platform", { value: realPlatform });
  });

  it.each([
    ["darwin", "/Library/Audio/Plug-Ins/VST3/Serum2.vst3"],
    ["win32", "C:/Program Files/Common Files/VST3/Serum2.vst3"],
    ["win32", "C:/Users/me/AppData/Local/Programs/Common/VST3/Serum2.vst3"],
    ["win32", "C:/Program Files/Common Files/VST3/Serum2(x64).vst3"],
  ] as const)("on %s finds %s", (platform, installed) => {
    onPlatform(platform, installed);

    expect(hasVst3("Serum2.vst3")).toBe(true);
    expect(hasVst3("Other.vst3")).toBe(false);
  });

  it("falls back to the default Windows folders without the env vars", () => {
    vi.stubEnv("CommonProgramFiles", undefined);
    vi.stubEnv("LOCALAPPDATA", undefined);
    onPlatform("win32", "/AppData/Local/Programs/Common/VST3/Serum2.vst3");

    expect(hasVst3("Serum2.vst3")).toBe(true);
  });
});
