#!/usr/bin/env node
// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

/**
 * Opens an Ableton Live project and waits until THAT project is the one
 * serving MCP.
 *
 * The waiting is the hard part. Live keeps the outgoing Set's MCP server up
 * until the swap actually happens, and a dialog can hold the swap off for as
 * long as it likes, so "a server answered" is not evidence the new Set loaded.
 * We therefore wait for the running server to go away and a new one to come
 * back. A dialog watcher runs the whole time to clear the modals that would
 * otherwise block the swap forever.
 *
 * NOTE: macOS and Windows. On macOS it needs Accessibility (System Settings →
 * Privacy & Security → Accessibility) for the app responsible for this process
 * — the terminal or editor the tests run under, and AEServer when macOS cannot
 * pin one down. Windows uses UI Automation (windows/live-windows-ui.ts).
 *
 * IMPORTANT: Any projects that are auto-opened need to have the Producer Pal device in them.
 *            If using Live templates, the device must be frozen or the code will be missing
 *            (the device, but not the code, is copied into the template).
 *
 * Usage: node evals/scenarios/open-live-set.ts /path/to/project.als
 */

// The MCP poll loop below sleeps between requests, which is exactly what Node's
// bundled undici stalls. See the module for why.
import "#evals/shared/install-fetch-dispatcher.ts";
import { exec } from "node:child_process";
import { existsSync } from "node:fs";
import { basename, resolve as resolvePath } from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { MCP_URL } from "#evals/shared/mcp-url.ts";
import { MIN_LIVE_VERSION } from "#src/shared/config.ts";
import {
  ASSISTIVE_ACCESS_DENIED,
  ASSISTIVE_ACCESS_FIX,
  LIVE_PROCESS,
  runOsascript,
  startDialogWatcher,
  type DialogWatcher,
} from "./helpers/open-live-set/open-live-set-dialogs.ts";
import { nextReadyStreak } from "./helpers/open-live-set/open-live-set-ready.ts";
import { ABLETON_APP } from "./helpers/open-live-set/ableton-app.ts";
import { countLiveSetLoad } from "./helpers/open-live-set/live-app/live-set-loads.ts";
import {
  launchLiveWindows,
  windowsDialogText,
  windowsDismissDialog,
  windowsWindowTitles,
} from "./helpers/open-live-set/windows/live-windows-ui.ts";
import { TOOLS } from "#evals/shared/tool-names.ts";
import { sleep } from "#evals/shared/sleep.ts";

const IS_WINDOWS = process.platform === "win32";
const POLL_INTERVAL_MS = 250;
// Consecutive successful probes required before the server counts as up. See
// nextReadyStreak() for why one success alone isn't enough.
const READY_STREAK_REQUIRED = 2;
// A swap takes ~1.5s once nothing is in its way. The headroom is for the
// dialogs, which hold Live at the old Set until the watcher clicks them.
const SERVER_STOP_TIMEOUT_MS = 20000;
// A cold Live launch, plus the crash-recovery dialog when there was a crash.
const SERVER_START_TIMEOUT_MS = 45000;
// Live shows this instead of opening a Set that a newer version saved.
const UNSUPPORTED_VERSION_TEXT = "newer version of Live";

let liveSetOpens = 0;

/**
 * Opens an Ableton Live project, clearing any dialogs in the way.
 * @param projectPath - Path to the .als file
 */
export async function openLiveSet(projectPath: string): Promise<void> {
  const absolutePath = resolvePath(projectPath);

  if (!existsSync(absolutePath)) {
    throw new Error(`Project file not found: ${absolutePath}`);
  }

  await assertAssistiveAccess();

  const watcher = startDialogWatcher();
  let askedLive = false;

  try {
    const wasServing = await serverIsAnswering();

    await openAbletonLiveProject(absolutePath);
    liveSetOpens++;
    askedLive = true;

    // Only wait for a teardown there is something to tear down. With Live shut
    // (or its Set device-less) nothing is serving, and the wait would just burn
    // its whole timeout.
    if (wasServing) {
      await waitForServerToStop(watcher);
    }

    await waitForServerToStart(watcher);
    await verifyLoadedSet(absolutePath);
    // A dialog we failed to clear must not pass as a loaded Set.
    watcher.assertClean();
  } finally {
    await watcher.stop();

    // Last, so a cold-launched Live is up. A load that failed may leak too.
    if (askedLive) {
      await countLiveSetLoad();
    }
  }
}

/**
 * Counts the Live Sets this process has opened. Under vitest that means this
 * test file, since each one loads its own copy of this module.
 * @returns The number of opens
 */
export function countLiveSetOpens(): number {
  return liveSetOpens;
}

/**
 * Checks whether anything is serving on the MCP port. Cheaper than a full MCP
 * handshake, which is all the teardown poll needs.
 * @returns True if the port answered
 */
export async function serverIsAnswering(): Promise<boolean> {
  try {
    const response = await fetch(new URL("/config", MCP_URL), {
      signal: AbortSignal.timeout(2000),
    });

    return response.ok;
  } catch {
    return false;
  }
}

/**
 * Fails when AppleScript cannot drive Live's UI.
 *
 * Everything that clears a dialog goes through System Events, and a missing
 * Accessibility grant makes those calls raise an ordinary AppleScript error
 * that the watcher's `try` swallows. The open then dies 20s later saying Live
 * would not swap Sets, which sends you looking at Live. Check up front so the
 * message names the permission instead.
 *
 * The grant belongs to whichever app is responsible for this process — the
 * terminal or editor the tests run under, or AEServer when macOS cannot pin
 * one down. An entry already switched on can still be stale; toggling it off
 * and on re-records it.
 */
async function assertAssistiveAccess(): Promise<void> {
  if (IS_WINDOWS) {
    return;
  }

  // Finder is always running, so this probes the permission rather than
  // whether some particular app happens to be up.
  const { error } = await runOsascript(
    'tell application "System Events" to tell process "Finder" to return count of windows',
  );

  if (error?.includes(ASSISTIVE_ACCESS_DENIED)) {
    throw new Error(
      "AppleScript is not allowed assistive access, so the dialogs that block " +
        `a Set swap cannot be clicked. ${ASSISTIVE_ACCESS_FIX} ` +
        `osascript said: ${error}`,
    );
  }
}

/**
 * Opens the project file with Ableton Live.
 * @param projectPath - Absolute path to the .als file
 * @returns A promise that resolves when the open command completes
 */
async function openAbletonLiveProject(projectPath: string): Promise<void> {
  if (IS_WINDOWS) {
    await launchLiveWindows(ABLETON_APP, projectPath, envWithoutTestMarkers());

    return;
  }

  return await new Promise((resolve, reject) => {
    exec(
      `open -g -a "${ABLETON_APP}" "${projectPath}"`,
      { env: envWithoutTestMarkers() },
      (error) => {
        if (error) {
          reject(new Error(`Failed to open project: ${error.message}`));
        } else {
          resolve();
        }
      },
    );
  });
}

/**
 * The current environment minus vitest's markers. macOS `open` hands the
 * caller's environment to an app it COLD-STARTS, so a Live launched from the
 * e2e suite would inherit VITEST=true — which makes the server treat
 * ~/.producer-pal as inert (see config-markdown-store.ts), silently emptying
 * global context, memory, and skill overrides. An already-running Live keeps
 * whatever environment it started with, so without this the suite tests a
 * different server depending on whether Live happened to be open.
 *
 * @returns A copy of process.env with the vitest markers removed
 */
function envWithoutTestMarkers(): NodeJS.ProcessEnv {
  const env = { ...process.env };

  for (const key of Object.keys(env)) {
    if (key.startsWith("VITEST")) {
      delete env[key];
    }
  }

  delete env.NODE_ENV;

  return env;
}

/**
 * Waits for the Set that was open to stop serving MCP. That teardown is the
 * only reliable sign Live let go of it — the alternative, trusting the first
 * server that answers, hands the caller the outgoing Set.
 * @param watcher - Throws if a dialog keeps resisting the click
 */
async function waitForServerToStop(watcher: DialogWatcher): Promise<void> {
  const start = Date.now();

  while (Date.now() - start < SERVER_STOP_TIMEOUT_MS) {
    watcher.assertClean();

    if (!(await serverIsAnswering())) {
      return;
    }

    await sleep(POLL_INTERVAL_MS);
  }

  throw new Error(
    `The Set that was already open never stopped serving MCP ` +
      `(${SERVER_STOP_TIMEOUT_MS}ms). Live did not swap Sets. ` +
      (await describeLiveState()),
  );
}

/**
 * Waits for the newly opened Set to start serving MCP.
 * @param watcher - Throws if a dialog resists the click, or Live shows no
 *   windows for too long
 */
async function waitForServerToStart(watcher: DialogWatcher): Promise<void> {
  const start = Date.now();
  let readyStreak = 0;

  while (Date.now() - start < SERVER_START_TIMEOUT_MS) {
    watcher.assertNotStuck();

    const refusal = await dismissUnsupportedVersionAlert();

    if (refusal != null) {
      throw new Error(
        `Live would not open the Set. ${refusal} ` +
          "Point ABLETON_APP at a Live that can open it, or rebuild the Set " +
          `in Live ${MIN_LIVE_VERSION}, the oldest Producer Pal supports. ` +
          "Live cannot save a Set back to an older version.",
      );
    }

    readyStreak = nextReadyStreak(readyStreak, await mcpServerIsReady());

    if (readyStreak >= READY_STREAK_REQUIRED) {
      return;
    }

    await sleep(POLL_INTERVAL_MS);
  }

  throw new Error(
    `MCP server not responsive after ${SERVER_START_TIMEOUT_MS}ms. ` +
      (await describeLiveState()),
  );
}

/**
 * Probes the MCP server once.
 * @returns True if it answered with the tools a loaded Set serves
 */
async function mcpServerIsReady(): Promise<boolean> {
  try {
    const transport = new StreamableHTTPClientTransport(new URL(MCP_URL));
    const client = new Client(
      { name: "open-live-set", version: "1.0.0" },
      { capabilities: {} },
    );

    await client.connect(transport);

    // List tools and verify ppal-connect is present
    const { tools } = await client.listTools();
    const toolNames = tools.map((t) => t.name);

    if (!toolNames.includes(TOOLS.connect)) {
      throw new Error("ppal-connect tool not found");
    }

    if (toolNames.length < 2) {
      throw new Error("Expected more than one tool in the MCP server");
    }

    await client.close();

    return true;
  } catch {
    return false;
  }
}

/**
 * Checks that the Set now serving is the one we asked for, by window title.
 *
 * Corroboration rather than the guarantee — the server restart is that. Live
 * titles a saved Set's window with its file name. Every window is searched, not
 * just the front one, since a floating Max or plugin window is often in front.
 * No readable titles means no check: a missing Accessibility grant shouldn't
 * fail every open.
 * @param projectPath - Absolute path to the .als file
 */
async function verifyLoadedSet(projectPath: string): Promise<void> {
  const expected = basename(projectPath, ".als");
  const titles = await liveWindowTitles();

  if (titles.length > 0 && !titles.includes(expected)) {
    throw new Error(
      `No Live window is showing "${expected}" (open: ${titles.join(", ")}). ` +
        "The server that answered belongs to a different Set.",
    );
  }
}

/**
 * Dismisses Live's "made with a newer version of Live" alert, if it is showing.
 *
 * Live puts this up INSTEAD of opening the Set, so the Set never loads and the
 * server never comes back. Clicking it away matters as much as reporting it:
 * left up, the alert blocks every later open too, which is what turns one bad
 * Set into a timeout on every remaining test file.
 * @returns Live's own message, or null if the alert is not showing
 */
async function dismissUnsupportedVersionAlert(): Promise<string | null> {
  if (IS_WINDOWS) {
    return await windowsDismissDialog(ABLETON_APP, UNSUPPORTED_VERSION_TEXT);
  }

  return await runAppleScript(`
    tell application "System Events"
      tell process "${LIVE_PROCESS}"
        repeat with w in windows
          try
            if subrole of w is "AXDialog" then
              tell group 1 of w
                repeat with t in static texts
                  if value of t contains "${UNSUPPORTED_VERSION_TEXT}" then
                    set alertText to value of t
                    click button 1
                    return alertText
                  end if
                end repeat
              end tell
            end if
          end try
        end repeat
      end tell
    end tell
    return ""
  `);
}

/**
 * What Live looks like right now, for a timeout message. A bare "not
 * responsive" leaves you guessing; the Set on screen and any dialog still up
 * usually name the problem outright.
 * @returns A one-line description
 */
async function describeLiveState(): Promise<string> {
  const titles = await liveWindowTitles();
  const dialog = IS_WINDOWS
    ? await windowsDialogText(ABLETON_APP)
    : await liveDialogText();

  const state =
    titles.length > 0
      ? `Live windows: ${titles.join(", ")}.`
      : "Live has no readable windows (not running, or stuck on a dialog?).";

  return dialog == null ? state : `${state} Dialog on screen: ${dialog}`;
}

/**
 * The messages of any dialogs Live is showing (macOS).
 * @returns The messages, or null when there are none
 */
async function liveDialogText(): Promise<string | null> {
  return await runAppleScript(`
    tell application "System Events"
      tell process "${LIVE_PROCESS}"
        set out to ""
        repeat with w in windows
          if subrole of w is "AXDialog" then
            try
              repeat with t in static texts of group 1 of w
                set out to out & (value of t) & " "
              end repeat
            end try
          end if
        end repeat
        return out
      end tell
    end tell
  `);
}

/**
 * Reads the titles of Live's windows. The loaded Set names one of them.
 * @returns The titles, or an empty array if Live isn't scriptable right now
 */
async function liveWindowTitles(): Promise<string[]> {
  if (IS_WINDOWS) {
    return await windowsWindowTitles(ABLETON_APP);
  }

  const output = await runAppleScript(`
    tell application "System Events"
      tell process "${LIVE_PROCESS}"
        set out to ""
        repeat with w in windows
          set n to ""
          try
            set n to name of w as text
          end try
          if n is not "" then set out to out & n & linefeed
        end repeat
        return out
      end tell
    end tell
  `);

  return output == null ? [] : output.split("\n");
}

/**
 * Runs an AppleScript and returns its output.
 * @param script - The AppleScript source
 * @returns Trimmed output, or null if it failed or printed nothing. Live not
 *   running and Accessibility not granted both land here, and neither is worth
 *   failing an open over on its own.
 */
async function runAppleScript(script: string): Promise<string | null> {
  const { output } = await runOsascript(script);

  return output;
}

// CLI entry point
if (import.meta.url === `file://${process.argv[1]}`) {
  const projectPath = process.argv[2];

  if (!projectPath) {
    console.error("Usage: node evals/scenarios/open-live-set.ts <path>");
    process.exit(1);
  }

  try {
    await openLiveSet(projectPath);
  } catch (error) {
    console.error(`Error: ${(error as Error).message}`);
    process.exit(1);
  }
}
