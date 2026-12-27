// export-windows.mjs — the Windows side of export-audio.mjs: drive Live's
// Export dialog with PowerShell, where macOS uses AppleScript.
//
// Nothing here uses keystrokes or focus, so Live can stay in the background:
// - Live's menu bar is a native Win32 menu, so Arrangement View, Select All and
//   Export Audio/Video run by posting their command ids (looked up by label;
//   the ids change). Posted, not sent: the Export dialog is modal, and a sent
//   command would wait for it to close.
// - The Export dialog is a UI Automation pane. Each option is a Button with an
//   On/Off value that Invoke toggles. A label of the same name sits beside it,
//   so match on control type too. The Rendered Track list opens with Expand
//   and its entries are MenuItems ("Main, checked" for the current one).
// - The save dialog is the standard Windows one. Its file name box has no UI
//   Automation patterns, so the path goes in with WM_SETTEXT.

import { execFile } from "node:child_process";

const POWERSHELL_TIMEOUT_MS = 90_000;

// Windows PowerShell prints in the console's legacy code page unless told
// otherwise, which garbles non-ASCII names.
const UTF8_OUTPUT =
  "[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding $false;";

/**
 * Open Live's Export dialog, set it up and save into `dir` under Live's
 * default file name. Rendering starts once this returns.
 * @param {object} o - Options.
 * @param {string} o.track - Rendered Track value ("Main" or a track name).
 * @param {string} o.dir - Absolute output directory (fresh/empty).
 * @param {string[]} o.offList - Options to turn off.
 * @param {string[]} o.onList - Options to turn on.
 * @returns {Promise<void>} Resolves once the save dialog is answered.
 */
export async function windowsExport({ track, dir, offList, onList }) {
  const { output, error } = await powerShell(
    exportScript(track, dir, offList, onList),
  );
  if (error != null) {
    throw new Error(`Export failed: ${error}`);
  }
  if (output !== "ok") {
    const said = output?.replace(/^error: /, "") ?? "no output";
    throw new Error(`Export failed: ${said}`);
  }
}

/**
 * The PowerShell that drives the export. Prints "ok", or throws.
 * @param {string} track - Rendered Track value.
 * @param {string} dir - Output directory.
 * @param {string[]} offList - Options to turn off.
 * @param {string[]} onList - Options to turn on.
 * @returns {string} The PowerShell source.
 */
function exportScript(track, dir, offList, onList) {
  return `
    $ErrorActionPreference = 'Stop'
    try {
    $p = Get-Process | Where-Object { $_.ProcessName -like 'Ableton Live*' } | Select-Object -First 1
    if ($null -eq $p) { throw "Live isn't running" }
    Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes
    Add-Type -Namespace PPal -Name Export -MemberDefinition '[DllImport("user32.dll")] public static extern bool PostMessage(IntPtr h, uint m, IntPtr w, IntPtr l); [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern IntPtr SendMessage(IntPtr h, uint m, IntPtr w, string l); [DllImport("user32.dll")] public static extern IntPtr GetMenu(IntPtr h); [DllImport("user32.dll")] public static extern int GetMenuItemCount(IntPtr m); [DllImport("user32.dll")] public static extern IntPtr GetSubMenu(IntPtr m, int i); [DllImport("user32.dll")] public static extern uint GetMenuItemID(IntPtr m, int i); [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern int GetMenuString(IntPtr m, uint id, System.Text.StringBuilder s, int max, uint flags);'
    $U32 = [PPal.Export] # not $W: PowerShell names ignore case, and $w is a window
    $A = [System.Windows.Automation.AutomationElement]
    $S = [System.Windows.Automation.TreeScope]
    $T = [System.Windows.Automation.ControlType]
    function New-Cond($prop, $value) { New-Object System.Windows.Automation.PropertyCondition($prop, $value) }
    $procCond = New-Cond $A::ProcessIdProperty $p.Id
    function Get-Wins { $A::RootElement.FindAll($S::Children, $procCond) }
    function Wait-For($what, [scriptblock]$find, $tries = 40) {
      for ($i = 0; $i -lt $tries; $i++) {
        $found = & $find
        if ($null -ne $found) { return $found }
        Start-Sleep -Milliseconds 250
      }
      throw "$what did not appear"
    }
    function Get-Export { foreach ($w in Get-Wins) { $d = $w.FindFirst($S::Children, (New-Cond $A::NameProperty 'Export Audio/Video')); if ($null -ne $d) { return $d } } }
    function Get-Control($dlg, $name) { $dlg.FindAll($S::Children, (New-Cond $A::NameProperty $name)) | Where-Object { $_.Current.ControlType -ne $T::Text } | Select-Object -First 1 }
    function Get-Value($e) { $e.GetCurrentPattern([System.Windows.Automation.ValuePattern]::Pattern).Current.Value }
    function Invoke-It($e) { $e.GetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern).Invoke() }
    function Post-Menu($label) {
      foreach ($w in Get-Wins) {
        $h = [IntPtr]$w.Current.NativeWindowHandle
        $m = $U32::GetMenu($h)
        if ($m -eq [IntPtr]::Zero) { continue }
        for ($i = 0; $i -lt $U32::GetMenuItemCount($m); $i++) {
          $sub = $U32::GetSubMenu($m, $i)
          for ($j = 0; $j -lt $U32::GetMenuItemCount($sub); $j++) {
            $sb = New-Object System.Text.StringBuilder 256
            [void]$U32::GetMenuString($sub, $j, $sb, 256, 0x400)
            if (($sb.ToString() -split "\`t")[0] -eq $label) {
              [void]$U32::PostMessage($h, 0x111, [IntPtr]$U32::GetMenuItemID($sub, $j), [IntPtr]::Zero) # WM_COMMAND
              return
            }
          }
        }
      }
      throw "Live's menu has no '$label' item"
    }

    # Close an Export dialog left open, else the menu opens nothing new.
    $old = Get-Export
    if ($null -ne $old) { Invoke-It (Get-Control $old 'Cancel'); Start-Sleep -Milliseconds 500 }

    # Whole-arrangement range: Arrangement View, then Select All.
    Post-Menu 'Arrangement View'
    Post-Menu 'Select All'
    Post-Menu 'Export Audio/Video...'
    $dlg = Wait-For 'The Export dialog' { Get-Export }
    $chooser = Wait-For 'The Rendered Track control' { Get-Control $dlg 'Rendered Track Chooser' }

    # Pick the Rendered Track from its menu. Verify and retry: a mistimed
    # pick would otherwise render the wrong track.
    $track = ${psString(track)}
    for ($i = 0; $i -lt 4 -and (Get-Value $chooser) -ne $track; $i++) {
      $chooser.GetCurrentPattern([System.Windows.Automation.ExpandCollapsePattern]::Pattern).Expand()
      $items = Wait-For 'The Rendered Track list' { $all = $dlg.FindAll($S::Descendants, (New-Cond $A::ControlTypeProperty $T::MenuItem)); if ($all.Count -gt 0) { ,$all } }
      $item = $items | Where-Object { ($_.Current.Name -replace ', checked$', '') -eq $track } | Select-Object -First 1
      if ($null -eq $item) {
        $names = ($items | ForEach-Object { $_.Current.Name -replace ', checked$', '' }) -join ', '
        $chooser.GetCurrentPattern([System.Windows.Automation.ExpandCollapsePattern]::Pattern).Collapse()
        throw "Rendered Track has no '$track'. It offers: $names"
      }
      Invoke-It $item
      Start-Sleep -Milliseconds 400
    }
    if ((Get-Value $chooser) -ne $track) { throw "Could not set Rendered Track to '$track'" }

    # Force every option: they are sticky across exports. A disabled one
    # (Include Return and Main Effects, for Main) is left as it is.
    $want = @{}
    foreach ($n in ${psArray(offList)}) { $want[$n] = 'Off' }
    foreach ($n in ${psArray(onList)}) { $want[$n] = 'On' }
    foreach ($n in $want.Keys) {
      $b = Get-Control $dlg $n
      if ($null -eq $b) { throw "The Export dialog has no '$n' option" }
      if (-not $b.Current.IsEnabled) { continue }
      if ((Get-Value $b) -eq $want[$n]) { continue }
      Invoke-It $b
      # The value updates a moment after Invoke.
      [void](Wait-For "'$n' $($want[$n])" { if ((Get-Value $b) -eq $want[$n]) { $true } } 8)
    }

    Invoke-It (Get-Control $dlg 'Export')

    # The save dialog: put the folder in front of Live's default name, Save.
    $saveCond = New-Object System.Windows.Automation.AndCondition($procCond, (New-Cond $A::ClassNameProperty '#32770'))
    $save = Wait-For 'The save dialog' { $A::RootElement.FindFirst($S::Descendants, $saveCond) } 60
    $edit = Wait-For 'Its file name box' { $save.FindAll($S::Descendants, (New-Cond $A::AutomationIdProperty '1001')) | Where-Object { $_.Current.ClassName -eq 'Edit' } | Select-Object -First 1 }
    $path = Join-Path ${psString(dir)} $edit.Current.Name
    [void]$U32::SendMessage([IntPtr]$edit.Current.NativeWindowHandle, 0x000C, [IntPtr]::Zero, $path) # WM_SETTEXT
    $ok = $save.FindFirst($S::Children, (New-Cond $A::AutomationIdProperty '1'))
    [void]$U32::PostMessage([IntPtr]$ok.Current.NativeWindowHandle, 0x00F5, [IntPtr]::Zero, [IntPtr]::Zero) # BM_CLICK
    'ok'
    } catch {
      'error: ' + $_.Exception.Message # stderr would arrive as CLIXML
      # Don't leave a half-set Export dialog up.
      try { $d = Get-Export; if ($null -ne $d) { Invoke-It (Get-Control $d 'Cancel') } } catch {}
    }
  `;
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
          error: err ? firstLine(stderr) || err.message : null,
        });
      },
    );
  });
}

/**
 * The first line of PowerShell's error text: the message, without its
 * position and category lines.
 * @param {string} text - stderr.
 * @returns {string} The first non-empty line.
 */
function firstLine(text) {
  return (
    text
      .replaceAll("\r", "")
      .split("\n")
      .find((line) => line.trim() !== "")
      ?.trim() ?? ""
  );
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
 * A JS string array as a PowerShell array literal.
 * @param {string[]} items - The strings.
 * @returns {string} e.g. `@('a', 'b')`.
 */
function psArray(items) {
  return `@(${items.map(psString).join(", ")})`;
}
