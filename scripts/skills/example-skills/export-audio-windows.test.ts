// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { execFile } from "node:child_process";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  lastPowerShellScript,
  powerShellReturns,
  UTF8_OUTPUT,
} from "#evals/scenarios/helpers/open-live-set/windows/powershell-test-helpers.ts";
import { windowsExport } from "../../../examples/skills/ableton-export-audio/export-windows.mjs";

vi.mock(import("node:child_process"), () => ({
  execFile: vi.fn() as unknown as typeof execFile,
}));

const OPTIONS = {
  track: "Tom's Bass",
  dir: "C:\\Temp\\ppal-render-x",
  offList: ["Normalize", "Encode PCM"],
  onList: ["Encode MP3"],
};

describe("export-audio on Windows", () => {
  beforeEach(() => {
    vi.mocked(execFile).mockReset();
  });

  it("drives the Export dialog through Live's menu and UI Automation", async () => {
    powerShellReturns("ok\r\n");

    await expect(windowsExport(OPTIONS)).resolves.toBeUndefined();
    const script = lastPowerShellScript();

    expect(vi.mocked(execFile).mock.lastCall?.[0]).toBe("powershell.exe");
    expect(script).toContain("Post-Menu 'Export Audio/Video...'");
    expect(script).toContain("$track = 'Tom''s Bass'");
    expect(script).toContain("@('Normalize', 'Encode PCM')");
    expect(script).toContain("@('Encode MP3')");
    expect(script).toContain("Join-Path 'C:\\Temp\\ppal-render-x'");
  });

  it("doubles curly quotes, which PowerShell also ends a string at", async () => {
    powerShellReturns("ok\r\n");

    await windowsExport({
      ...OPTIONS,
      track: "x\u2019; Start-Process calc; #\u2018\u201A\u201B",
    });

    expect(lastPowerShellScript()).toContain(
      "$track = 'x\u2019\u2019; Start-Process calc; #\u2018\u2018\u201A\u201A\u201B\u201B'",
    );
  });

  it("passes on what went wrong in the dialog", async () => {
    powerShellReturns("error: Rendered Track has no 'Nope'. It offers: Main");

    await expect(windowsExport(OPTIONS)).rejects.toThrow(
      "Export failed: Rendered Track has no 'Nope'. It offers: Main",
    );
  });

  it("asks PowerShell for UTF-8, so non-ASCII track names survive", async () => {
    powerShellReturns("error: Rendered Track has no 'Nope'. It offers: Café");

    await expect(windowsExport(OPTIONS)).rejects.toThrow("It offers: Café");
    expect(lastPowerShellScript().startsWith(UTF8_OUTPUT)).toBe(true);
  });

  it("reports a PowerShell failure by its first line", async () => {
    powerShellReturns("", "\r\nAccess denied\r\nAt line:1 char:1\r\n");

    await expect(windowsExport(OPTIONS)).rejects.toThrow(
      "Export failed: Access denied",
    );
  });

  it("fails when PowerShell prints nothing", async () => {
    powerShellReturns("");

    await expect(windowsExport(OPTIONS)).rejects.toThrow(
      "Export failed: no output",
    );
  });
});
