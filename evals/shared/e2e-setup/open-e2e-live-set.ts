// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { killLiveProcess } from "#evals/scenarios/helpers/open-live-set/live-app/kill-live.ts";
import { livePid } from "#evals/scenarios/helpers/open-live-set/live-app/live-pid.ts";
import { readLiveSetLoads } from "#evals/scenarios/helpers/open-live-set/live-app/live-set-loads.ts";
import { openLiveSet } from "#evals/scenarios/open-live-set.ts";
import { sleep } from "#evals/shared/sleep.ts";
import { forgetRemoteScriptPort } from "#src/mcp-server/rpc/remote-script/remote-script-client.ts";
import {
  remoteScriptAnswers,
  waitForRemoteScript,
} from "./remote-script-answers.ts";

/**
 * How many Sets one Live may load before it is restarted. Every load leaves
 * about 1 MB on Live's V8 heap, and Live crashes at about 1,350 loads.
 */
const DEFAULT_MAX_SET_LOADS = 1000;

/** macOS can refuse to open an app in the moment after it exits. */
const RELAUNCH_WAIT_MS = 2000;

/**
 * Open a Live Set for an e2e test, first restarting a Live that has loaded too
 * many. All of it has to fit in the e2e config's `hookTimeout`.
 *
 * @param projectPath - Path to the .als file
 */
export async function openE2eLiveSet(projectPath: string): Promise<void> {
  const maxLoads = maxSetLoads();
  const live = readLiveSetLoads();

  if (live == null || live.loads < maxLoads || (await livePid()) !== live.pid) {
    await openLiveSet(projectPath);

    return;
  }

  const hadRemoteScript = await remoteScriptAnswers();

  console.warn(
    `Restarting Live: it has loaded ${live.loads} Sets (limit ${maxLoads}), and each one leaks memory.`,
  );
  await killLiveProcess(live.pid);
  await sleep(RELAUNCH_WAIT_MS);
  await openLiveSet(projectPath);

  // It starts later than MCP does, and a suite that needs it has already
  // checked for it by now.
  if (hadRemoteScript) {
    forgetRemoteScriptPort();
    await waitForRemoteScript();
  }
}

/**
 * Read the limit, which E2E_MAX_SET_LOADS overrides.
 *
 * @returns How many Sets one Live may load
 * @throws When the override isn't a whole number above 0
 */
function maxSetLoads(): number {
  const override = process.env.E2E_MAX_SET_LOADS;

  if (override == null) {
    return DEFAULT_MAX_SET_LOADS;
  }

  if (!/^[1-9]\d*$/.test(override)) {
    throw new Error(
      `E2E_MAX_SET_LOADS must be a whole number above 0, not "${override}".`,
    );
  }

  return Number(override);
}
