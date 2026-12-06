// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { execFile, execFileSync, spawn } from "node:child_process";
import { EventEmitter } from "node:events";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  launchLiveWindows,
  liveExePath,
  liveImageName,
  windowsDialogScan,
  windowsDialogText,
  windowsDismissDialog,
  windowsLiveMajorVersion,
  windowsWindowTitles,
} from "./live-windows-ui.ts";

vi.mock(import("node:child_process"), () => ({
  // execFile carries a __promisify__ property a bare mock lacks.
  execFile: vi.fn() as unknown as typeof execFile,
  execFileSync: vi.fn(),
  spawn: vi.fn(),
}));

const APP = "Ableton Live 12 Suite";
const EXE =
  "C:\\ProgramData\\Ableton\\Live 12 Suite\\Program\\Ableton Live 12 Suite.exe";

/**
 * Makes the next PowerShell call print `stdout`, or fail with `stderr`.
 * @param stdout - What the script prints
 * @param stderr - Error text; a non-empty value fails the call
 */
function powerShellReturns(stdout: string, stderr = ""): void {
  vi.mocked(execFile).mockImplementationOnce(((
    _file: string,
    _args: string[],
    _options: unknown,
    callback: (error: Error | null, stdout: string, stderr: string) => void,
  ) => {
    callback(stderr === "" ? null : new Error("exit 1"), stdout, stderr);
  }) as unknown as typeof execFile);
}

/** @returns The decoded script of the last PowerShell call */
function lastScript(): string {
  const args = vi.mocked(execFile).mock.lastCall?.[1] as string[];

  return Buffer.from(args.at(-1) ?? "", "base64").toString("utf16le");
}

describe("live-windows-ui", () => {
  beforeEach(() => {
    vi.mocked(execFile).mockReset();
    vi.mocked(execFileSync).mockReset();
    vi.mocked(spawn).mockReset();
  });

  describe("liveExePath", () => {
    it("finds an app name's exe under ProgramData", () => {
      expect(liveExePath(APP)).toBe(EXE);
    });

    it("keeps an absolute exe path as given", () => {
      expect(liveExePath("D:/Live/Live.exe")).toBe("D:/Live/Live.exe");
    });
  });

  it("names the process image after the exe", () => {
    expect(liveImageName(APP)).toBe(`${APP}.exe`);
    expect(liveImageName("D:\\Live\\Live 13.exe")).toBe("Live 13.exe");
  });

  it("launches the exe with the Set, detached", async () => {
    const child = Object.assign(new EventEmitter(), { unref: vi.fn() });

    vi.mocked(spawn).mockReturnValueOnce(child as never);
    const launched = launchLiveWindows(APP, "C:\\a.als", {});

    child.emit("spawn");
    await launched;

    expect(vi.mocked(spawn).mock.lastCall?.slice(0, 2)).toStrictEqual([
      EXE,
      ["C:\\a.als"],
    ]);
    expect(child.unref).toHaveBeenCalled();
  });

  it("rejects when the exe can't start", async () => {
    const child = new EventEmitter();

    vi.mocked(spawn).mockReturnValueOnce(child as never);
    const launched = launchLiveWindows(APP, "C:\\a.als", {});

    child.emit("error", new Error("ENOENT"));

    await expect(launched).rejects.toThrow("Failed to open project: ENOENT");
  });

  it("returns the scan output, CRs stripped", async () => {
    powerShellReturns("windows 1\r\nclicked unsaved\r\n");

    expect(await windowsDialogScan(APP)).toStrictEqual({
      output: "windows 1\nclicked unsaved",
      error: null,
    });
    expect(lastScript()).toContain("Get-Process -Name 'Ableton Live 12 Suite'");
  });

  it("clicks with a posted mouse click, which Live honours at startup", async () => {
    powerShellReturns("windows 1\n");
    await windowsDialogScan(APP);

    expect(lastScript()).toContain("PostMessage($h, 0x201");
    expect(lastScript()).not.toContain("InvokePattern");
  });

  it("keeps PowerShell's error text", async () => {
    powerShellReturns("", "boom");

    expect(await windowsDialogScan(APP)).toStrictEqual({
      output: null,
      error: "boom",
    });
  });

  it("dismisses a dialog by its text, quoting it for PowerShell", async () => {
    powerShellReturns("made with a newer version of Live\n");

    expect(await windowsDismissDialog(APP, "Live's newer")).toBe(
      "made with a newer version of Live",
    );
    expect(lastScript()).toContain("-like '*Live''s newer*'");
  });

  it("treats Live not running as no dialog", async () => {
    powerShellReturns("no-process\n");
    expect(await windowsDismissDialog(APP, "x")).toBeNull();

    powerShellReturns("no-process\n");
    expect(await windowsDialogText(APP)).toBeNull();
  });

  it("joins dialog messages", async () => {
    powerShellReturns("first\r\nsecond\r\n");

    expect(await windowsDialogText(APP)).toBe("first second");
  });

  it("reads Set names from window titles", async () => {
    powerShellReturns(
      "racks-test* - Ableton Live 12 Suite\r\nUntitled - Ableton Live 12 Suite\r\nMax\r\n",
    );

    expect(await windowsWindowTitles(APP)).toStrictEqual([
      "racks-test",
      "Untitled",
      "Max",
    ]);
  });

  it("has no titles when Live isn't running", async () => {
    powerShellReturns("no-process\n");

    expect(await windowsWindowTitles(APP)).toStrictEqual([]);
  });

  describe("windowsLiveMajorVersion", () => {
    it("returns the leading number of the exe version", () => {
      vi.mocked(execFileSync).mockReturnValueOnce("13.0b25\r\n");

      expect(windowsLiveMajorVersion(APP)).toBe(13);
    });

    it("returns null for a version without a number", () => {
      vi.mocked(execFileSync).mockReturnValueOnce("beta\r\n");

      expect(windowsLiveMajorVersion(APP)).toBeNull();
    });

    it("returns null when the exe can't be read", () => {
      vi.mocked(execFileSync).mockImplementationOnce(() => {
        throw new Error("not found");
      });

      expect(windowsLiveMajorVersion(APP)).toBeNull();
    });
  });
});
