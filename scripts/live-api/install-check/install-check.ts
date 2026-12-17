// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

/**
 * Before an MCP e2e or eval run: check that what Live will load came from this
 * checkout. A mismatch fails tests that look like real bugs, or passes them
 * against code that doesn't ship.
 *
 * Checks the User Library's remote script and companion devices match this
 * checkout, as does the remote script a running Live loaded. A Live that is
 * running but doesn't answer fails too: what it loaded can't be checked. The
 * device is only checked to be a debug build, not a current one. The test Sets
 * load the repo's own device, so the User Library's device copy doesn't matter.
 *
 * The remote script must be the plain copy, not the dev one with /probe and
 * /reload: `ppal-manage install-producer-pal` always writes the plain copy, so
 * a model that runs it over a dev copy leaves Live running a different build,
 * and every later connect tells the model to restart Live.
 *
 * Skip with E2E_INSTALL_CHECK=false (EVAL_INSTALL_CHECK=false for evals), to
 * test a different build on purpose. Skipped when MCP_URL names another
 * machine: nothing here is what it loads.
 */

import {
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseEnv } from "node:util";
import { GEN_UI_REMOTE_SCRIPT_FILES } from "#src/mcp-server/rpc/remote-script/bundle/gen-ui-remote-script-files.ts";
import { installedRemoteScriptBuild } from "#src/mcp-server/rpc/remote-script/bundle/remote-script-build.ts";
import { readRemoteScriptSource } from "#src/mcp-server/rpc/remote-script/bundle/remote-script-source.ts";
import {
  type RemoteScriptPing,
  remoteScriptPing,
} from "#src/mcp-server/rpc/remote-script/remote-script-client.ts";
import {
  installRemoteScript,
  remoteScriptPath,
} from "#src/mcp-server/rpc/remote-script/install/remote-script-install.ts";
import { pluginHostStatus } from "#src/portal/setup/plugin-host/plugin-host-install.ts";
import { readPluginHostSource } from "#src/portal/setup/plugin-host/plugin-host-source.ts";
import { isLoopbackHost } from "#src/shared/config.ts";
import { errorMessage } from "#src/shared/error-message.ts";
import { resolveInstallLibrary } from "../install/helpers/install-library.ts";
import { isLiveRunning } from "./live-process.ts";

const REPO_ROOT = join(import.meta.dirname, "../../..");
const SCRIPT_SOURCE = join(REPO_ROOT, "remote-script", "Producer_Pal");

/** Only a debug build carries this tool, and the hosted plug-in tests use it. */
const DEBUG_ONLY_TOOL = '"ppal-plugin-host"';

const FIX_SCRIPT = "npm run install:remote-script";

/** Only the dev copy, installed with `--probe`, has this file. */
const DEV_PROBE_FILE = "probe.py";

/** What the check reads, replaced in tests. */
export interface InstallCheckDeps {
  repoRoot: string;
  /** The User Library path, or throws why there isn't one */
  userLibrary: () => Promise<string>;
  ping: () => Promise<RemoteScriptPing>;
  /** Whether a Live process exists; throws when it can't tell */
  liveRunning: () => Promise<boolean>;
  /** False when the run skips remote script tests (E2E_REMOTE_SCRIPT=false) */
  remoteScript: boolean;
}

/**
 * Find every way the installed pieces differ from this checkout.
 *
 * @param deps - What to read; defaults to the real repo, library and Live
 * @returns One line per problem, each saying how to fix it; empty when all match
 */
export async function installCheck(
  deps: InstallCheckDeps = defaultDeps(),
): Promise<string[]> {
  const problems = deviceProblems(deps.repoRoot);

  if (!deps.remoteScript) {
    return problems;
  }

  let userLibrary: string;

  try {
    userLibrary = await deps.userLibrary();
  } catch (error) {
    return [...problems, errorMessage(error)];
  }

  return [
    ...problems,
    ...(await remoteScriptProblems(userLibrary, deps)),
    ...wrapperProblems(userLibrary, deps.repoRoot),
  ];
}

/**
 * Vitest global setup: throw when anything is off, so no test runs.
 */
export default async function setup(): Promise<void> {
  const mismatch = await installMismatch("E2E_INSTALL_CHECK");

  if (mismatch != null) {
    throw new Error(mismatch);
  }
}

/**
 * Run the check unless the run turned it off or talks to another machine.
 *
 * @param skipVar - The env var that turns the check off when "false"
 * @param deps - What to read; defaults to the real repo, library and Live
 * @returns What's off and how to fix it, or null when all matches
 */
export async function installMismatch(
  skipVar: string,
  deps: InstallCheckDeps = defaultDeps(),
): Promise<string | null> {
  if (process.env[skipVar] === "false" || isRemoteMcp()) {
    return null;
  }

  const problems = await installCheck(deps);

  return problems.length === 0
    ? null
    : [
        "What Live will load doesn't match this checkout:",
        ...problems.map((problem) => `- ${problem}`),
        `To test a different build on purpose, set ${skipVar}=false.`,
      ].join("\n");
}

/**
 * The real repo, User Library and Live, as the run's environment sets them.
 *
 * @returns The deps
 */
function defaultDeps(): InstallCheckDeps {
  return {
    repoRoot: REPO_ROOT,
    userLibrary: async () => {
      // The installers read .env; the e2e run doesn't, so read it here too.
      const { path } = await resolveInstallLibrary(
        process.env.ABLETON_USER_LIBRARY ?? dotEnv().ABLETON_USER_LIBRARY,
      );

      return path;
    },
    ping: remoteScriptPing,
    liveRunning: isLiveRunning,
    remoteScript: process.env.E2E_REMOTE_SCRIPT !== "false",
  };
}

/**
 * @param repoRoot - The checkout
 * @returns Why the device bundle won't do, if it won't
 */
function deviceProblems(repoRoot: string): string[] {
  const bundle = join(repoRoot, "max-for-live-device", "mcp-server.mjs");

  if (!existsSync(bundle)) {
    return ["No device build. Run `npm run build:debug`."];
  }

  if (!readFileSync(bundle, "utf8").includes(DEBUG_ONLY_TOOL)) {
    return [
      "The device is a release build, without the debug tools the tests use. Run `npm run build:debug`.",
    ];
  }

  return [];
}

/**
 * Compare the installed remote script with what the installer would write now,
 * and the one a running Live loaded with the installed one.
 *
 * @param userLibrary - The User Library Live uses
 * @param deps - Asks the running Live's script, and whether Live is running
 * @param deps.ping - Asks the running Live's script
 * @param deps.liveRunning - Whether a Live process exists
 * @returns Problems, with how to fix each
 */
async function remoteScriptProblems(
  userLibrary: string,
  deps: Pick<InstallCheckDeps, "ping" | "liveRunning">,
): Promise<string[]> {
  const installedPath = remoteScriptPath(userLibrary);
  const installed = installedRemoteScriptBuild(installedPath);

  if (installed == null || !existsSync(join(installedPath, "__init__.py"))) {
    return [`No remote script in ${userLibrary}. Run \`${FIX_SCRIPT}\`.`];
  }

  if (existsSync(join(installedPath, DEV_PROBE_FILE))) {
    return [
      `The remote script in ${installedPath} is the dev copy with /probe and /reload. Run \`${FIX_SCRIPT}\`, then restart Live if it's running.`,
    ];
  }

  const expected = expectedRemoteScriptBuild(
    GEN_UI_REMOTE_SCRIPT_FILES.some((name) =>
      existsSync(join(installedPath, name)),
    ),
  );

  if (installed !== expected) {
    return [
      `The remote script in ${installedPath} doesn't match this checkout. Run \`${FIX_SCRIPT}\`, then restart Live if it's running.`,
    ];
  }

  const running = await deps.ping();

  if (!running.running) {
    return await silentLiveProblems(deps.liveRunning);
  }

  if (running.scriptBuild !== installed) {
    return [
      "Live is running a different copy of the remote script than the one installed. Restart Live.",
    ];
  }

  return [];
}

/**
 * The remote script didn't answer. With no Live running that's fine: the tests
 * start Live, which loads the files just checked. A Live that is running but
 * silent (busy, hung, or Producer Pal not selected as a control surface) may
 * have loaded anything, so it can't pass.
 *
 * @param liveRunning - Whether a Live process exists
 * @returns A problem when Live may be running, else none
 */
async function silentLiveProblems(
  liveRunning: () => Promise<boolean>,
): Promise<string[]> {
  try {
    if (!(await liveRunning())) {
      return [];
    }
  } catch (error) {
    return [
      `Couldn't tell whether Live is running (${errorMessage(error)}), so its remote script can't be checked. Quit Live if it is running.`,
    ];
  }

  return [
    "Live is running but its remote script didn't answer, so what it loaded can't be checked. Select Producer Pal as a control surface in Live's Link, Tempo & MIDI settings, or quit Live.",
  ];
}

/**
 * The build ID the installer would produce from this checkout, found by
 * installing into a throwaway User Library. Gen-UI files follow the installed
 * copy, since an install flag chooses them.
 *
 * @param genUi - Whether the installed copy has the experimental generative
 *   UI's files
 * @returns The build ID
 */
function expectedRemoteScriptBuild(genUi: boolean): string | null {
  const library = mkdtempSync(join(tmpdir(), "ppal-install-check-"));

  try {
    const { path } = installRemoteScript(library, "");
    const source = readRemoteScriptSource(SCRIPT_SOURCE);

    for (const name of GEN_UI_REMOTE_SCRIPT_FILES) {
      rmSync(join(path, name), { force: true });

      if (genUi) {
        writeFileSync(join(path, name), source[name] ?? "");
      }
    }

    return installedRemoteScriptBuild(path);
  } finally {
    rmSync(library, { recursive: true, force: true });
  }
}

/**
 * @param userLibrary - The User Library Live uses
 * @param repoRoot - The checkout
 * @returns One problem naming the companion devices that differ, or none
 */
function wrapperProblems(userLibrary: string, repoRoot: string): string[] {
  const source = readPluginHostSource(repoRoot);
  const off = pluginHostStatus(userLibrary, source).filter(
    ({ state }) => state !== "current",
  );

  if (off.length === 0) {
    return [];
  }

  const names = off.map(({ name, state }) => `${name} (${state})`).join(", ");

  return [
    `Companion devices don't match this checkout: ${names}. Run \`npm run install:plugin-host\`.`,
  ];
}

/** @returns Whether MCP_URL names a server on another machine */
function isRemoteMcp(): boolean {
  const url = process.env.MCP_URL;

  return url != null && url !== "" && !isLoopbackHost(new URL(url).host);
}

/** @returns The repo's .env values, or none when there's no .env */
function dotEnv(): Record<string, string | undefined> {
  const path = join(REPO_ROOT, ".env");

  return existsSync(path) ? parseEnv(readFileSync(path, "utf8")) : {};
}
