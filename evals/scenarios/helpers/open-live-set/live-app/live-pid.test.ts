// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { execFile } from "node:child_process";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  lastPowerShellScript,
  powerShellReturns,
} from "#evals/scenarios/helpers/open-live-set/windows/powershell-test-helpers.ts";
import { livePid } from "./live-pid.ts";

vi.mock(import("node:child_process"), () => ({
  execFile: vi.fn() as unknown as typeof execFile,
  execFileSync: vi.fn(),
  spawn: vi.fn(),
}));

const LIVE_12 = "Ableton Live 12 Suite";
const PROCESSES = `
    1 /sbin/launchd
  310 /Applications/Ableton Live 13 Beta.app/Contents/MacOS/Live
  322 /Applications/${LIVE_12}.app/Contents/App-Resources/Extensions/Index/Ableton Index
33264 /Applications/${LIVE_12}.app/Contents/MacOS/Live
33300 /Other/${LIVE_12}.app/Contents/MacOS/Live
`;

/**
 * Fake what `ps` answers.
 * @param stdout - Its output, or null to make it fail
 */
function psReturns(stdout: string | null): void {
  vi.mocked(execFile).mockImplementationOnce(((
    _command: string,
    _args: string[],
    _options: unknown,
    callback: (error: Error | null, stdout: string) => void,
  ) => {
    callback(stdout == null ? new Error("exit 1") : null, stdout ?? "");
  }) as unknown as typeof execFile);
}

describe("livePid", () => {
  beforeEach(() => {
    vi.mocked(execFile).mockReset();
    vi.stubGlobal("process", { ...process, platform: "darwin" });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it.each([
    [LIVE_12, 33264],
    [`${LIVE_12}.app`, 33264],
    ["ableton live 13 beta", 310],
    [`/Other/${LIVE_12}.app`, 33300],
    [`/Other/${LIVE_12}.app/`, 33300],
  ])("finds the Live that %s names, not another one", async (app, pid) => {
    psReturns(PROCESSES);

    expect(await livePid(app)).toBe(pid);
  });

  it.each(["Live 12 Suite", `/Elsewhere/${LIVE_12}.app`])(
    "answers null when only other Lives run (%s)",
    async (app) => {
      psReturns(PROCESSES);

      expect(await livePid(app)).toBeNull();
    },
  );

  it("answers null when ps fails", async () => {
    psReturns(null);

    expect(await livePid(LIVE_12)).toBeNull();
  });

  it("matches the .exe path on Windows", async () => {
    vi.stubGlobal("process", { ...process, platform: "win32" });
    powerShellReturns("5120\r\n");

    expect(await livePid("D:/Lives/12.3/Live 12.exe")).toBe(5120);
    expect(lastPowerShellScript()).toContain("Get-Process -Name 'Live 12'");
    expect(lastPowerShellScript()).toContain(
      "$_.Path -eq 'D:\\Lives\\12.3\\Live 12.exe'",
    );
  });

  it("answers null on Windows when that Live isn't running", async () => {
    vi.stubGlobal("process", { ...process, platform: "win32" });
    powerShellReturns("");

    expect(await livePid(LIVE_12)).toBeNull();
  });
});
