// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

/**
 * The Windows side of open-live-set: launching Live with a Set, and reading and
 * clicking its dialogs through UI Automation (PowerShell), where macOS uses
 * `open -a` and AppleScript.
 *
 * Live draws a dialog as a Pane inside its main window, holding the message as
 * Text and the choices as Buttons. A separate dialog window is checked too.
 */

import { execFile, spawn } from "node:child_process";
import { win32 } from "node:path";
import { type OsascriptResult } from "../open-live-set-dialogs.ts";
import { readVersion } from "./read-version.ts";

const POWERSHELL_TIMEOUT_MS = 15_000;

/** What the prelude prints when Live isn't running. */
const NO_PROCESS = "no-process";

// Clicks a button by posting a mouse click to its window, which neither moves
// the pointer nor needs focus. Don't use UI Automation's Invoke: Live ignores
// it on the crash-recovery dialog shown at startup, though it reports success.
// The C# compiles only when there is something to click, keeping polls fast.
const INVOKE_BUTTON = `
    function Invoke-Button($b) {
      if ($null -eq $b) { throw 'no such button' }
      if (-not ('PPal.Win' -as [type])) {
        Add-Type -Namespace PPal -Name Win -MemberDefinition '[StructLayout(LayoutKind.Sequential)] public struct POINT { public int X; public int Y; } [DllImport("user32.dll")] public static extern bool PostMessage(IntPtr h, uint m, IntPtr w, IntPtr l); [DllImport("user32.dll")] public static extern bool ScreenToClient(IntPtr h, ref POINT p);'
      }
      $w = $b
      while ($null -ne $w -and $w.Current.NativeWindowHandle -eq 0) { $w = [System.Windows.Automation.TreeWalker]::ControlViewWalker.GetParent($w) }
      if ($null -eq $w) { throw 'no window holds the button' }
      $h = [IntPtr]$w.Current.NativeWindowHandle
      $r = $b.Current.BoundingRectangle
      $pt = New-Object PPal.Win+POINT
      $pt.X = [int]($r.X + $r.Width / 2); $pt.Y = [int]($r.Y + $r.Height / 2)
      [void][PPal.Win]::ScreenToClient($h, [ref]$pt)
      $at = [IntPtr](($pt.Y -shl 16) -bor ($pt.X -band 0xFFFF))
      [void][PPal.Win]::PostMessage($h, 0x200, [IntPtr]0, $at) # WM_MOUSEMOVE
      [void][PPal.Win]::PostMessage($h, 0x201, [IntPtr]1, $at) # WM_LBUTTONDOWN
      Start-Sleep -Milliseconds 50
      [void][PPal.Win]::PostMessage($h, 0x202, [IntPtr]0, $at) # WM_LBUTTONUP
    }`;

/**
 * Live's .exe for an app name, or an absolute .exe path as given. Launch this
 * exe rather than the .als: the file association may belong to another Live.
 *
 * @param app - App name like "Ableton Live 12 Suite", or an absolute .exe path
 * @returns The .exe path
 */
export function liveExePath(app: string): string {
  if (/^[A-Za-z]:[\\/]/.test(app)) {
    return app;
  }

  const edition = app.replace(/^Ableton /, "");

  return `C:\\ProgramData\\Ableton\\${edition}\\Program\\${app}.exe`;
}

/**
 * The image name Windows lists Live's process under, like
 * "Ableton Live 12 Suite.exe".
 *
 * @param app - App name or .exe path
 * @returns The exe's file name
 */
export function liveImageName(app: string): string {
  // win32: the path has backslashes, which posix basename keeps
  return win32.basename(liveExePath(app));
}

/**
 * Opens a Set in Live, cold-launching it if needed. A running Live takes the
 * file from the new process, which then exits.
 *
 * @param app - App name or .exe path
 * @param projectPath - Absolute path to the .als file
 * @param env - Environment for a cold-started Live
 * @returns A promise that resolves once the process started
 */
export async function launchLiveWindows(
  app: string,
  projectPath: string,
  env: NodeJS.ProcessEnv,
): Promise<void> {
  return await new Promise((resolve, reject) => {
    const child = spawn(liveExePath(app), [projectPath], {
      detached: true,
      stdio: "ignore",
      env,
    });

    child.once("error", (error) => {
      reject(new Error(`Failed to open project: ${error.message}`));
    });
    child.once("spawn", () => {
      child.unref();
      resolve();
    });
  });
}

/**
 * One dialog-watcher poll. Clicks No on "Save changes?" and on crash recovery.
 * Output matches the macOS script: "no-process", or "windows N" followed by
 * "clicked unsaved", "clicked recovery" or "failed <error>" lines.
 *
 * @param app - App name or .exe path
 * @param signal - Aborting kills PowerShell
 * @returns The output, or the error text when PowerShell failed
 */
export async function windowsDialogScan(
  app: string,
  signal?: AbortSignal,
): Promise<OsascriptResult> {
  return await runPowerShell(
    `${prelude(app)}
    "windows " + $wins.Count
    foreach ($d in $dialogs) {
      $msg = Get-DialogText $d
      $label = if ($msg -like 'Save changes*') { 'unsaved' } elseif ($msg -like '*recover*') { 'recovery' } else { $null }
      if ($null -eq $label) { continue }
      $no = Get-DialogButtons $d | Where-Object { $_.Current.Name -eq 'No' } | Select-Object -First 1
      try { Invoke-Button $no; "clicked $label" } catch { "failed " + $_.Exception.Message }
    }`,
    signal,
  );
}

/**
 * Clicks the first button of a dialog whose message contains `text`.
 *
 * @param app - App name or .exe path
 * @param text - Part of the dialog's message
 * @returns The dialog's message, or null if none matched
 */
export async function windowsDismissDialog(
  app: string,
  text: string,
): Promise<string | null> {
  const { output } = await runPowerShell(
    `${prelude(app)}
    foreach ($d in $dialogs) {
      $msg = Get-DialogText $d
      if ($msg -like ${psString(`*${text}*`)}) { Invoke-Button (Get-DialogButtons $d | Select-Object -First 1); $msg; exit }
    }`,
  );

  return output === NO_PROCESS ? null : output;
}

/**
 * The messages of every dialog Live is showing.
 *
 * @param app - App name or .exe path
 * @returns The messages joined by spaces, or null when there are none
 */
export async function windowsDialogText(app: string): Promise<string | null> {
  const { output } = await runPowerShell(
    `${prelude(app)}
    foreach ($d in $dialogs) { Get-DialogText $d }`,
  );

  return output === NO_PROCESS ? null : (output?.replaceAll("\n", " ") ?? null);
}

/**
 * The names of the Sets in Live's windows ("racks-test* - Ableton Live 12
 * Suite" gives "racks-test"). Other windows keep their whole title.
 *
 * @param app - App name or .exe path
 * @returns The names, or an empty array when Live isn't running
 */
export async function windowsWindowTitles(app: string): Promise<string[]> {
  const { output } = await runPowerShell(
    `${prelude(app)}
    foreach ($w in $wins) { $w.Current.Name }`,
  );

  if (output == null || output === NO_PROCESS) {
    return [];
  }

  return output
    .split("\n")
    .map((title) => title.trim().replace(/\*? - Ableton Live.*$/, ""));
}

/**
 * The version of a Live install, from its .exe ("13.0b25" gives "13.0").
 *
 * @param app - App name or .exe path
 * @returns The version, or null when it can't be read
 */
export function windowsLiveVersion(app: string): string | null {
  return readVersion(
    "powershell.exe",
    powerShellArgs(
      `(Get-Item -LiteralPath ${psString(liveExePath(app))}).VersionInfo.ProductVersion`,
    ),
  );
}

/**
 * The process id of the running Live, matched by its .exe path: two installs of
 * one edition share an image name.
 *
 * @param app - App name or .exe path
 * @returns The id, or null when that Live isn't running
 */
export async function windowsLivePid(app: string): Promise<number | null> {
  const exe = win32.normalize(liveExePath(app));
  const { output } = await runPowerShell(
    `Get-Process -Name ${psString(processName(app))} -ErrorAction SilentlyContinue | Where-Object { $_.Path -eq ${psString(exe)} } | Select-Object -First 1 -ExpandProperty Id`,
  );

  return output == null ? null : Number(output);
}

/**
 * The name PowerShell lists Live's process under: the image name without .exe.
 *
 * @param app - App name or .exe path
 * @returns The process name
 */
function processName(app: string): string {
  return liveImageName(app).replace(/\.exe$/i, "");
}

/**
 * Finds Live's windows and the dialogs in them. Prints "no-process" and stops
 * when Live isn't running.
 *
 * @param app - App name or .exe path
 * @returns PowerShell defining $wins, $dialogs and the dialog functions
 */
function prelude(app: string): string {
  return `
    $ErrorActionPreference = 'Stop'
    $p = Get-Process -Name ${psString(processName(app))} -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($null -eq $p) { '${NO_PROCESS}'; exit }
    Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes
    $A = [System.Windows.Automation.AutomationElement]
    $S = [System.Windows.Automation.TreeScope]
    $T = [System.Windows.Automation.ControlType]
    function New-Cond($prop, $value) { New-Object System.Windows.Automation.PropertyCondition($prop, $value) }
    $wins = $A::RootElement.FindAll($S::Children, (New-Cond $A::ProcessIdProperty $p.Id))
    $dialogs = foreach ($w in $wins) { $w; $w.FindAll($S::Children, (New-Cond $A::ControlTypeProperty $T::Pane)) }
    function Get-DialogText($d) { ($d.FindAll($S::Children, (New-Cond $A::ControlTypeProperty $T::Text)) | ForEach-Object { $_.Current.Name }) -join ' ' }
    function Get-DialogButtons($d) { $d.FindAll($S::Children, (New-Cond $A::ControlTypeProperty $T::Button)) }
    ${INVOKE_BUTTON}
  `;
}

/**
 * Runs a PowerShell script, keeping the failure.
 *
 * @param script - The PowerShell source
 * @param signal - Aborting kills PowerShell
 * @returns The trimmed output, or the error text when PowerShell failed
 */
async function runPowerShell(
  script: string,
  signal?: AbortSignal,
): Promise<OsascriptResult> {
  return await new Promise((resolve) => {
    execFile(
      "powershell.exe",
      powerShellArgs(script),
      { timeout: POWERSHELL_TIMEOUT_MS, signal, windowsHide: true },
      (error, stdout, stderr) => {
        const output = error ? "" : stdout.replaceAll("\r", "").trim();

        resolve({
          output: output === "" ? null : output,
          error: error ? stderr.trim() || error.message : null,
        });
      },
    );
  });
}

/**
 * Arguments that run a script without quoting trouble: Windows command lines
 * mangle embedded quotes, so the script goes base64-encoded.
 *
 * @param script - The PowerShell source
 * @returns powershell.exe arguments
 */
// Windows PowerShell prints in the console's legacy code page; Node reads UTF-8.
const UTF8_OUTPUT =
  "[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding $false;";

function powerShellArgs(script: string): string[] {
  return [
    "-NoProfile",
    "-NonInteractive",
    "-EncodedCommand",
    Buffer.from(`${UTF8_OUTPUT}${script}`, "utf16le").toString("base64"),
  ];
}

/**
 * Quotes a value as a PowerShell literal string.
 *
 * @param value - The raw value
 * @returns The value in single quotes
 */
function psString(value: string): string {
  return `'${value.replaceAll("'", "''")}'`;
}
