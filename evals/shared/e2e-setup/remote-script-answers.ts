// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { resolveRemoteScriptPort } from "#src/mcp-server/rpc/remote-script/remote-script-client.ts";
import { sleep } from "#evals/shared/sleep.ts";

/** How long a just-opened Live gets for the remote script to answer. */
const SCRIPT_START_MS = 15_000;

/**
 * Whether the Producer Pal remote script answers its ping. Only then can
 * ppal-create-device load plug-ins and Max devices, and only then do the skills
 * teach it.
 *
 * @returns True when GET /ping answered within a second
 */
export async function remoteScriptAnswers(): Promise<boolean> {
  return await fetch(
    `http://127.0.0.1:${await resolveRemoteScriptPort()}/ping`,
    {
      signal: AbortSignal.timeout(1000),
    },
  ).then(
    (response) => response.ok,
    () => false,
  );
}

/** Poll the remote script until it answers or SCRIPT_START_MS passes. */
export async function waitForRemoteScript(): Promise<void> {
  const until = Date.now() + SCRIPT_START_MS;

  while (!(await remoteScriptAnswers()) && Date.now() < until) {
    await sleep(500);
  }
}
