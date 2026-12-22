// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { execFileSync } from "node:child_process";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  liveAppMajorVersion,
  liveAppVersion,
} from "./live-app-major-version.ts";

vi.mock(import("node:child_process"), () => ({ execFileSync: vi.fn() }));

describe("liveAppMajorVersion", () => {
  beforeEach(() => {
    vi.mocked(execFileSync).mockReset();
  });

  it("returns the leading number of the bundle version", () => {
    vi.mocked(execFileSync).mockReturnValue("13.0b25 (2026-11-03_abc123)\n");

    expect(liveAppMajorVersion("Some Live", "darwin")).toBe(13);
  });

  it("reads the Info.plist of an app name under /Applications", () => {
    vi.mocked(execFileSync).mockReturnValue("12.3\n");
    liveAppMajorVersion("Some Live", "darwin");

    expect(vi.mocked(execFileSync).mock.calls[0]?.[1]).toContain(
      "/Applications/Some Live.app/Contents/Info.plist",
    );
  });

  it("reads the Info.plist of an absolute bundle path as given", () => {
    vi.mocked(execFileSync).mockReturnValue("12.3\n");
    liveAppMajorVersion("/elsewhere/Some Live.app", "darwin");

    expect(vi.mocked(execFileSync).mock.calls[0]?.[1]).toContain(
      "/elsewhere/Some Live.app/Contents/Info.plist",
    );
  });

  it("returns null when the version doesn't start with a number", () => {
    vi.mocked(execFileSync).mockReturnValue("beta\n");

    expect(liveAppMajorVersion("Some Live", "darwin")).toBeNull();
  });

  it("reads the exe on Windows", () => {
    vi.mocked(execFileSync).mockReturnValue("12.4.16\r\n");

    expect(liveAppMajorVersion("Some Live", "win32")).toBe(12);
    expect(vi.mocked(execFileSync).mock.calls[0]?.[0]).toBe("powershell.exe");
  });

  it("returns null when the bundle can't be read", () => {
    vi.mocked(execFileSync).mockImplementation(() => {
      throw new Error("no such file");
    });

    expect(liveAppMajorVersion("Some Live", "darwin")).toBeNull();
  });
});

describe("liveAppVersion", () => {
  it.each([
    ["12.3.8 (2026-04-20_abc123)\n", "12.3.8"],
    ["13.0b25 (2026-11-03_abc123)\n", "13.0"],
  ])("reads %j as %s", (printed, version) => {
    vi.mocked(execFileSync).mockReturnValue(printed);

    expect(liveAppVersion("Some Live", "darwin")).toBe(version);
  });
});
