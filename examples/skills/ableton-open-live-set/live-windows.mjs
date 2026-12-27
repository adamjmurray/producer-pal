// live-windows.mjs — the Windows side of open-live-set.mjs: find Live's
// process, run its menu items, read its window titles and answer its dialogs.
//
// Nothing here uses keystrokes or focus, so Live can stay in the background.
// Live's menu bar is a native Win32 menu: an item runs by posting its command
// id to the main window, looked up by label each time since the ids change.
// A Live dialog is a UI Automation pane holding Text and Buttons; a button is
// clicked by posting mouse messages to its window. Don't use UI Automation's
// Invoke instead: Live ignores it on the crash-recovery dialog at startup,
// though it reports success.

import { execFile, spawn } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";

const POWERSHELL_TIMEOUT_MS = 15_000;
const NO_PROCESS = "no-process";

// Windows PowerShell prints in the console's legacy code page unless told
// otherwise, which garbles non-ASCII names.
const UTF8_OUTPUT =
  "[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding $false;";

// Live's process, plus Win32 and UI Automation helpers. The C# compiles only
// when a script clicks something, keeping polls fast.
const PRELUDE = `
  $ErrorActionPreference = 'Stop'
  $p = Get-Process | Where-Object { $_.ProcessName -like 'Ableton Live*' } | Select-Object -First 1
  if ($null -eq $p) { '${NO_PROCESS}'; exit }
  Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes
  $A = [System.Windows.Automation.AutomationElement]
  $S = [System.Windows.Automation.TreeScope]
  $T = [System.Windows.Automation.ControlType]
  function New-Cond($prop, $value) { New-Object System.Windows.Automation.PropertyCondition($prop, $value) }
  $wins = $A::RootElement.FindAll($S::Children, (New-Cond $A::ProcessIdProperty $p.Id))
  $dialogs = foreach ($w in $wins) { $w; $w.FindAll($S::Children, (New-Cond $A::ControlTypeProperty $T::Pane)) }
  # Static: the text of a native message box, like the updater's
  function Get-DialogText($d) { ($d.FindAll($S::Children, [System.Windows.Automation.Condition]::TrueCondition) | Where-Object { $_.Current.ControlType -eq $T::Text -or $_.Current.ClassName -eq 'Static' } | ForEach-Object { $_.Current.Name }) -join ' ' }
  function Get-DialogButtons($d) { $d.FindAll($S::Children, (New-Cond $A::ControlTypeProperty $T::Button)) }
  function Add-Win32 {
    if ('PPal.Win' -as [type]) { return }
    Add-Type -Namespace PPal -Name Win -MemberDefinition '[StructLayout(LayoutKind.Sequential)] public struct POINT { public int X; public int Y; } [DllImport("user32.dll")] public static extern bool PostMessage(IntPtr h, uint m, IntPtr w, IntPtr l); [DllImport("user32.dll")] public static extern bool ScreenToClient(IntPtr h, ref POINT p); [DllImport("user32.dll")] public static extern IntPtr GetMenu(IntPtr h); [DllImport("user32.dll")] public static extern int GetMenuItemCount(IntPtr m); [DllImport("user32.dll")] public static extern IntPtr GetSubMenu(IntPtr m, int i); [DllImport("user32.dll")] public static extern uint GetMenuItemID(IntPtr m, int i); [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern int GetMenuString(IntPtr m, uint id, System.Text.StringBuilder s, int max, uint flags);'
  }
  function Invoke-Button($b) {
    Add-Win32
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
  }
`;

/**
 * Live's running process.
 * @returns {Promise<{pid: string, exe: string} | undefined>} Its pid and .exe
 *   path, or undefined if Live isn't running.
 */
export async function windowsLiveProcess() {
  const { output } = await powerShell(
    `$p = Get-Process | Where-Object { $_.ProcessName -like 'Ableton Live*' } | Select-Object -First 1
    if ($null -ne $p) { "$($p.Id)\`t$($p.Path)" }`,
  );
  if (output == null) {
    return undefined;
  }
  const [pid, exe] = output.split("\t");
  return { pid, exe };
}

/**
 * Live's .exe for --app: an absolute .exe path as given, or an app name like
 * "Ableton Live 12 Suite", found under %ProgramData%\Ableton.
 * @param {string} app - App name or .exe path.
 * @returns {string} The .exe path.
 */
export function windowsLiveExe(app) {
  if (/\.exe$/i.test(app)) {
    if (!existsSync(app)) {
      throw new Error(`--app: no such file: ${app}`);
    }
    return app;
  }
  const root = join(process.env.ProgramData ?? "C:\\ProgramData", "Ableton");
  const found = [];
  try {
    for (const dir of readdirSync(root)) {
      const exe = join(root, dir, "Program", `${app}.exe`);
      if (existsSync(exe)) {
        return exe;
      }
      found.push(dir);
    }
  } catch {
    // No Ableton folder: nothing installed there.
  }
  throw new Error(
    `--app: no "${app}.exe" in ${root}` +
      (found.length > 0 ? ` (it has: ${found.join(", ")})` : "") +
      `. Pass an app name like "Ableton Live 12 Suite", or the .exe path.`,
  );
}

/**
 * The .exe Windows opens .als files with.
 * @returns {Promise<string>} The .exe path.
 */
export async function windowsDefaultLiveExe() {
  const { output, error } = await powerShell(
    `$prog = (Get-ItemProperty -LiteralPath 'Registry::HKEY_CLASSES_ROOT\\.als').'(default)'
    (Get-ItemProperty -LiteralPath "Registry::HKEY_CLASSES_ROOT\\$prog\\shell\\open\\command").'(default)'`,
  );
  const exe = /^"([^"]+\.exe)"|^(\S+\.exe)/i.exec(output ?? "");
  if (exe == null) {
    const said = error ? ` (${error})` : "";
    throw new Error(
      `No app is set to open .als files${said}. Pass --app "Ableton Live 12 Suite" (or the .exe path).`,
    );
  }
  return exe[1] ?? exe[2];
}

/**
 * Start Live's .exe. A running Live takes a file from the new process, which
 * then exits; with no Live running it launches one.
 * @param {string} exe - Live's .exe path.
 * @param {string[]} args - The .als path, or nothing.
 * @returns {Promise<void>} Resolves once the process started.
 */
export function windowsLaunch(exe, args) {
  return new Promise((done, fail) => {
    const child = spawn(exe, args, { detached: true, stdio: "ignore" });
    child.once("error", (err) =>
      fail(new Error(`Couldn't start ${exe}: ${err.message}`, { cause: err })),
    );
    child.once("spawn", () => {
      child.unref();
      done();
    });
  });
}

/**
 * Run an item of Live's menu bar, like "New Live Set" or "Quit".
 * @param {string} label - The item's label, without its shortcut.
 * @returns {Promise<string | null>} The error, or null once it's posted.
 */
export async function windowsMenuItem(label) {
  const { output, error } = await powerShell(
    `${PRELUDE}
    Add-Win32
    foreach ($w in $wins) {
      $h = [IntPtr]$w.Current.NativeWindowHandle
      $m = [PPal.Win]::GetMenu($h)
      if ($m -eq [IntPtr]::Zero) { continue }
      for ($i = 0; $i -lt [PPal.Win]::GetMenuItemCount($m); $i++) {
        $sub = [PPal.Win]::GetSubMenu($m, $i)
        for ($j = 0; $j -lt [PPal.Win]::GetMenuItemCount($sub); $j++) {
          $sb = New-Object System.Text.StringBuilder 256
          [void][PPal.Win]::GetMenuString($sub, $j, $sb, 256, 0x400)
          if (($sb.ToString() -split "\`t")[0] -eq ${psString(label)}) {
            [void][PPal.Win]::PostMessage($h, 0x111, [IntPtr][PPal.Win]::GetMenuItemID($sub, $j), [IntPtr]::Zero) # WM_COMMAND
            'posted'; exit
          }
        }
      }
    }`,
  );
  if (output === "posted") {
    return null;
  }
  if (output === NO_PROCESS) {
    return "Live isn't running";
  }
  return error ?? `Live's menu has no "${label}" item`;
}

/**
 * Find a blocking Live dialog and answer it. Prints a tag line plus the
 * dialog's text, the same as the macOS script, or nothing.
 * @param {{unsaved: boolean, recovery: boolean}} discard - What may be lost.
 * @returns {Promise<string | null>} The output.
 */
export async function windowsAnswerDialog(discard) {
  const { output } = await powerShell(
    `${PRELUDE}
    foreach ($d in $dialogs) {
      $msg = Get-DialogText $d
      if ($msg -eq '') { continue }
      $btn = @{}
      $first = $null
      foreach ($b in Get-DialogButtons $d) { $btn[$b.Current.Name] = $b; if ($null -eq $first) { $first = $b } }
      if ($msg -like '*recover your work*') {
        if (${psBool(discard.recovery)} -and $btn.ContainsKey('No')) { Invoke-Button $btn['No']; "recovery-no\`n$msg" } else { "recovery\`n$msg" }
        exit
      }
      if ($msg -like '*newer version of Live*' -or $msg -like '*cannot be loaded*') {
        if ($null -ne $first) { Invoke-Button $first }
        "newer\`n$msg"; exit
      }
      if ($msg -like 'Save changes*') {
        if (${psBool(discard.unsaved)} -and $btn.ContainsKey('No')) { Invoke-Button $btn['No']; "unsaved-dont-save\`n$msg" }
        elseif ($btn.ContainsKey('Cancel')) { Invoke-Button $btn['Cancel']; "unsaved-cancel\`n$msg" }
        else { "unsaved\`n$msg" }
        exit
      }
    }`,
  );
  return output === NO_PROCESS ? null : output;
}

/**
 * The text of every dialog Live is showing.
 * @returns {Promise<string | null>} The text, or null when there is none.
 */
export async function windowsDialogText() {
  const { output } = await powerShell(
    `${PRELUDE}
    foreach ($d in $dialogs) { Get-DialogText $d }`,
  );
  return output == null || output === NO_PROCESS
    ? null
    : output.replaceAll("\n", " ");
}

/**
 * The Set names in Live's window titles: "My Song* - Ableton Live 12 Suite"
 * gives "My Song". Other windows keep their whole title.
 * @returns {Promise<string[]>} The names; empty when Live isn't running.
 */
export async function windowsWindowTitles() {
  const { output } = await powerShell(
    `${PRELUDE}
    foreach ($w in $wins) { $w.Current.Name }`,
  );
  if (output == null || output === NO_PROCESS) {
    return [];
  }
  return output
    .split("\n")
    .map((title) => title.trim().replace(/\*? - Ableton Live.*$/, ""))
    .filter((title) => title !== "");
}

/**
 * Run a PowerShell script without throwing. Encoded, since Windows command
 * lines mangle quotes, and that also skips the script execution policy.
 * @param {string} script - The PowerShell source.
 * @returns {Promise<{output: string | null, error: string | null}>} Trimmed
 *   stdout (null if empty or failed), and the error text if it failed.
 */
function powerShell(script) {
  const source = `${UTF8_OUTPUT}${script}`;
  const encoded = Buffer.from(source, "utf16le").toString("base64");
  const args = ["-NoProfile", "-NonInteractive", "-EncodedCommand", encoded];
  return new Promise((done) => {
    execFile(
      "powershell.exe",
      args,
      { timeout: POWERSHELL_TIMEOUT_MS, windowsHide: true },
      (err, stdout, stderr) => {
        const output = err ? "" : stdout.replaceAll("\r", "").trim();
        done({
          output: output === "" ? null : output,
          error: err ? stderr.trim() || err.message : null,
        });
      },
    );
  });
}

/**
 * Quote a value as a PowerShell literal string. PowerShell also ends one at a
 * curly single quote (U+2018 to U+201B), so those are doubled too.
 * @param {string} value - The raw value.
 * @returns {string} The value in single quotes.
 */
function psString(value) {
  return `'${value.replaceAll(/['\u2018-\u201B]/g, "$&$&")}'`;
}

/**
 * A JS boolean as a PowerShell one.
 * @param {boolean} value - The value.
 * @returns {string} `$true` or `$false`.
 */
function psBool(value) {
  return value ? "$true" : "$false";
}
