// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { execFile } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  lastPowerShellScript,
  powerShellReturns,
  UTF8_OUTPUT,
} from "#evals/scenarios/helpers/open-live-set/windows/powershell-test-helpers.ts";
import {
  windowsAnswerDialog,
  windowsDefaultLiveExe,
  windowsDialogText,
  windowsLiveExe,
  windowsLiveProcess,
  windowsMenuItem,
  windowsWindowTitles,
} from "../../../examples/skills/ableton-open-live-set/live-windows.mjs";
import { runDialogScript } from "../../../examples/skills/ableton-open-live-set/open-live-set.mjs";

vi.mock(import("node:child_process"), () => ({
  execFile: vi.fn() as unknown as typeof execFile,
}));

vi.mock(import("node:fs"), async (importOriginal) => ({
  ...(await importOriginal()),
  existsSync: vi.fn(),
  readdirSync: vi.fn(),
}));

const execFileMock = vi.mocked(execFile);

describe("open-live-set on Windows", () => {
  const programData = process.env.ProgramData;

  beforeEach(() => {
    execFileMock.mockReset();
    vi.mocked(existsSync).mockReset();
    vi.mocked(readdirSync).mockReset();
    process.env.ProgramData = "C:\\ProgramData";
  });

  afterEach(() => {
    process.env.ProgramData = programData;
  });

  it("answers dialogs with UI Automation in place of AppleScript", async () => {
    powerShellReturns("unsaved-cancel\r\nSave changes?\r\n");

    await expect(
      runDialogScript({ unsaved: false, recovery: true }, "win32"),
    ).resolves.toBe("unsaved-cancel\nSave changes?");
    expect(execFileMock.mock.lastCall?.[0]).toBe("powershell.exe");
    expect(lastPowerShellScript()).toContain(
      "if ($false -and $btn.ContainsKey('No'))",
    );
    expect(lastPowerShellScript()).toContain(
      "if ($true -and $btn.ContainsKey('No'))",
    );
  });

  it("reads no dialog when Live isn't running", async () => {
    powerShellReturns("no-process");

    await expect(
      windowsAnswerDialog({ unsaved: true, recovery: true }),
    ).resolves.toBeNull();
  });

  it("keeps the Set names from Live's window titles", async () => {
    powerShellReturns(
      "My Song* - Ableton Live 12 Suite\r\nUntitled - Ableton Live 13 Beta\r\n\r\nLive",
    );

    await expect(windowsWindowTitles()).resolves.toStrictEqual([
      "My Song",
      "Untitled",
      "Live",
    ]);
  });

  it("asks PowerShell for UTF-8, so a non-ASCII Set name survives", async () => {
    powerShellReturns("Café 東京* - Ableton Live 12 Suite\r\n");

    await expect(windowsWindowTitles()).resolves.toStrictEqual(["Café 東京"]);
    expect(lastPowerShellScript().startsWith(UTF8_OUTPUT)).toBe(true);
  });

  it("reads no windows or dialog text when Live isn't running", async () => {
    powerShellReturns("no-process");
    await expect(windowsWindowTitles()).resolves.toStrictEqual([]);

    powerShellReturns("no-process");
    await expect(windowsDialogText()).resolves.toBeNull();
  });

  it("joins the text of every dialog", async () => {
    powerShellReturns("First\r\nSecond");

    await expect(windowsDialogText()).resolves.toBe("First Second");
  });

  it("posts a menu item by its label", async () => {
    powerShellReturns("posted");

    await expect(windowsMenuItem("New Live Set")).resolves.toBeNull();
    expect(lastPowerShellScript()).toContain("-eq 'New Live Set'");
  });

  it("explains a menu item it couldn't post", async () => {
    powerShellReturns("");
    await expect(windowsMenuItem("Quit")).resolves.toBe(
      `Live's menu has no "Quit" item`,
    );

    powerShellReturns("no-process");
    await expect(windowsMenuItem("Quit")).resolves.toBe("Live isn't running");

    powerShellReturns("", "Access denied");
    await expect(windowsMenuItem("Quit")).resolves.toBe("Access denied");
  });

  it("reads Live's pid and .exe", async () => {
    powerShellReturns("1234\tC:\\Live\\Ableton Live 12 Suite.exe\r\n");

    await expect(windowsLiveProcess()).resolves.toStrictEqual({
      pid: "1234",
      exe: "C:\\Live\\Ableton Live 12 Suite.exe",
    });

    powerShellReturns("");
    await expect(windowsLiveProcess()).resolves.toBeUndefined();
  });

  it("finds an --app name's .exe under ProgramData", () => {
    const exe = join(
      "C:\\ProgramData",
      "Ableton",
      "Live 12 Suite",
      "Program",
      "Ableton Live 12 Suite.exe",
    );

    vi.mocked(readdirSync).mockReturnValue([
      "Live 13 Beta",
      "Live 12 Suite",
    ] as never);
    vi.mocked(existsSync).mockImplementation((p) => p === exe);

    expect(windowsLiveExe("Ableton Live 12 Suite")).toBe(exe);
    expect(() => windowsLiveExe("Ableton Live 9")).toThrow(
      "(it has: Live 13 Beta, Live 12 Suite)",
    );
  });

  it("takes an --app .exe path as given, if it exists", () => {
    vi.mocked(existsSync).mockReturnValueOnce(true).mockReturnValueOnce(false);

    expect(windowsLiveExe("D:\\Live\\Live.exe")).toBe("D:\\Live\\Live.exe");
    expect(() => windowsLiveExe("D:\\Live\\Gone.exe")).toThrow("no such file");
  });

  it("names the .exe Windows opens .als files with", async () => {
    powerShellReturns(
      '"C:\\ProgramData\\Ableton\\Live 13 Beta\\Program\\Ableton Live 13 Beta.exe" "%1"',
    );

    await expect(windowsDefaultLiveExe()).resolves.toBe(
      "C:\\ProgramData\\Ableton\\Live 13 Beta\\Program\\Ableton Live 13 Beta.exe",
    );

    powerShellReturns("", "Cannot find path");
    await expect(windowsDefaultLiveExe()).rejects.toThrow(
      "No app is set to open .als files (Cannot find path)",
    );
  });
});
