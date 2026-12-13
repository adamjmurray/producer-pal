// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

/**
 * Checks what the Codex model actually read, from the session's rollout file.
 *
 * Codex cuts a tool result over its output budget (10,000 tokens for the code
 * mode models) down to its head and tail. The `--json` stream still carries the
 * whole result, so only the rollout shows the cut.
 */

import { readdir, readFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { TOOLS } from "#evals/shared/tool-names.ts";

/** Codex's markers for a cut tool result. */
const TRUNCATION_MARKER = /Warning: truncated output|tokens truncated…/;

/** How a connect call reads in a code-mode cell (`ppal_connect`) or by name. */
const CONNECT_CALL = /ppal[-_]connect/;

/**
 * Report a ppal-connect result the model only read part of.
 *
 * Only the last connect counts: a model that reads the result whole on a second
 * try did get the Skills.
 *
 * @param sessionId - The Codex thread id from the turn's stream
 * @param codexHome - Codex's state folder (`CODEX_HOME`, else `~/.codex`)
 * @returns Error message, or undefined when the last connect was read whole
 */
export async function codexTruncatedConnectError(
  sessionId: string,
  codexHome: string = process.env.CODEX_HOME ?? join(homedir(), ".codex"),
): Promise<string | undefined> {
  const file = await findRollout(join(codexHome, "sessions"), sessionId);

  if (file == null) {
    return undefined;
  }

  const truncated = lastConnectTruncated(await readFile(file, "utf8"));

  if (!truncated) {
    return undefined;
  }

  return (
    `the codex CLI cut the ${TOOLS.connect} result to its output budget, so ` +
    `the model never read all of the Skills. This run would grade something ` +
    `else.`
  );
}

/**
 * Read a rollout's items in order and report whether the last connect call's
 * output was cut.
 *
 * @param rollout - The rollout file's JSONL text
 * @returns True when the last connect output carries a truncation marker
 */
export function lastConnectTruncated(rollout: string): boolean {
  let inConnect = false;
  let truncated = false;

  for (const line of rollout.split("\n")) {
    const payload = parsePayload(line);

    if (payload == null) {
      continue;
    }

    const type = String(payload.type);

    if (type === "custom_tool_call" || type === "function_call") {
      inConnect = CONNECT_CALL.test(
        JSON.stringify([payload.input, payload.arguments, payload.name]),
      );
    } else if (type.endsWith("_output") && inConnect) {
      truncated = TRUNCATION_MARKER.test(JSON.stringify(payload.output));
    }
  }

  return truncated;
}

/**
 * @param line - One rollout line
 * @returns The line's payload object, or undefined for a blank or bad line
 */
function parsePayload(line: string): Record<string, unknown> | undefined {
  if (line.trim() === "") {
    return undefined;
  }

  try {
    const payload = (JSON.parse(line) as { payload?: unknown }).payload;

    return payload != null && typeof payload === "object"
      ? (payload as Record<string, unknown>)
      : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Find a session's rollout. Codex files it under `YYYY/MM/DD`, named
 * `rollout-<time>-<id>.jsonl`.
 *
 * @param sessionsDir - Codex's `sessions` folder
 * @param sessionId - The thread id to find
 * @returns The rollout's path, or undefined when there is none
 */
async function findRollout(
  sessionsDir: string,
  sessionId: string,
): Promise<string | undefined> {
  const suffix = `-${sessionId}.jsonl`;
  let entries;

  try {
    entries = await readdir(sessionsDir, {
      recursive: true,
      withFileTypes: true,
    });
  } catch {
    return undefined;
  }

  const match = entries.find(
    (entry) => entry.isFile() && entry.name.endsWith(suffix),
  );

  return match == null ? undefined : join(match.parentPath, match.name);
}
