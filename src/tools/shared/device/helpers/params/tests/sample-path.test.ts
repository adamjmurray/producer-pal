// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import {
  isSameSamplePath,
  isSampleFilePath,
  samplePathRefusal,
} from "../sample-path.ts";

const win = String.raw;

describe("samplePathRefusal", () => {
  it.each([
    win`C:\..\Samples\kick.aif`,
    win`C:\Samples\..\..\kick.aif`,
    win`C:/Samples\../..\kick.aif`,
    win`\\nas\Audio\..\kick.aif`,
    win`\\nas\Other\..\Audio\kick.aif`,
  ])("refuses %s, which climbs above its root", (path) => {
    expect(samplePathRefusal(path)).toBe(
      `'sample' path climbs above its root (got "${path}")`,
    );
  });

  it.each([
    "C:\\",
    "C:/",
    win`C:\Samples\..`,
    win`C:\Samples\kits\..`,
    win`C:\Samples\.`,
    win`\\nas`,
    win`\\nas\Audio`,
    "\\\\nas\\Audio\\",
  ])("refuses %s, which names a folder", (path) => {
    expect(samplePathRefusal(path)).toBe(
      `'sample' must name a file, not a folder (got "${path}")`,
    );
  });

  it.each([
    win`C:\Samples\kick.aif`,
    "C:/Samples/kick.aif",
    win`C:\Samples\x\..\kick.aif`,
    win`C:\kick.aif`,
    win`Z:\Audio\kick.aif`,
    win`\\nas\Audio\kick.aif`,
    win`\\nas\Audio\x\..\kick.aif`,
    win`\\?\C:\Samples\kick.aif`,
    "//nas/Audio/kick.aif",
    "//tmp/kick.aif",
    "/tmp/kick.aif",
    "/Library/x/../kick.aif",
    // Live on macOS loads a path that climbs above "/".
    "/../Users/a/kick.aif",
    "/a/b/../../../kick.aif",
    "/",
    "/Library/~old/kick.aif",
    "/Library/..kick.aif",
    "/Library/no-extension",
    // A backslash is part of the name on macOS.
    win`/Library/a\..\..\..\kick.aif`,
  ])("lets %s through", (path) => {
    expect(samplePathRefusal(path)).toBeNull();
  });
});

describe("isSampleFilePath", () => {
  it.each([
    "",
    "C:/",
    "C:\\",
    "C:",
    "/",
    "nas:/",
    win`\\nas`,
    win`\\nas\Audio`,
  ])("is false for %j", (path) => {
    expect(isSampleFilePath(path)).toBe(false);
  });

  it.each([
    "C:/kick.aif",
    "/kick.aif",
    win`\\nas\Audio\kick.aif`,
    "Z:/Audio/kick.aif",
  ])("is true for %j", (path) => {
    expect(isSampleFilePath(path)).toBe(true);
  });
});

describe("isSameSamplePath", () => {
  it("takes the spelling Live reports a Windows path in", () => {
    expect(
      isSameSamplePath("C:/Samples/kick.aif", win`C:\Samples\x\..\kick.aif`),
    ).toBe(true);
  });

  it("never matches a path that climbs above its root", () => {
    expect(isSameSamplePath("C:/kick.aif", win`C:\..\kick.aif`)).toBe(false);
  });

  it("minds case, since Live keeps the case it was sent", () => {
    expect(isSameSamplePath("C:/kick.aif", "C:/Kick.aif")).toBe(false);
  });
});
