// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

/**
 * Codex turns on extra tools per model from its model catalog: asking the
 * user, sleeping, and sub-agents. No flag turns them off. In an eval nobody
 * answers the ask, and a model that sleeps waiting for one runs the turn into
 * its timeout. So eval runs point Codex at a copy of its own catalog with
 * those tools off.
 */

import { execFile } from "node:child_process";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { agentCliCommand } from "../agent-cli/agent-cli-command.ts";
import {
  type AgentCliTransport,
  scrubAgentCliEnv,
} from "../agent-cli/agent-cli-transport.ts";

/** Catalogs already read, by executable: one Codex has one catalog. */
const catalogs = new Map<string, Promise<string>>();

/**
 * Write the restricted catalog into a session's working directory.
 * @param transport - The Codex transport, for its executable and env
 * @param workingDir - The session's working directory
 * @returns Codex arguments that load the catalog
 */
export async function codexModelCatalogArgs(
  transport: AgentCliTransport,
  workingDir: string,
): Promise<string[]> {
  const executable = process.env[transport.binEnvVar] ?? transport.bin;
  let catalog = catalogs.get(executable);

  if (catalog == null) {
    catalog = readCatalog(transport, executable).then(withoutExtraTools);
    catalogs.set(executable, catalog);
    // A failed read isn't kept, so the next session tries again.
    catalog.catch(() => catalogs.delete(executable));
  }

  const file = join(workingDir, "model-catalog.json");

  await writeFile(file, await catalog, "utf8");

  return ["-c", `model_catalog_json=${JSON.stringify(file)}`];
}

/**
 * Turn off every model's experimental tools and sub-agent tools.
 * @param raw - The catalog `codex debug models` printed
 * @returns The restricted catalog
 */
export function withoutExtraTools(raw: string): string {
  const parsed = JSON.parse(raw) as { models?: unknown };

  if (!Array.isArray(parsed.models)) {
    throw new Error("`codex debug models` printed no model catalog");
  }

  for (const model of parsed.models as Record<string, unknown>[]) {
    model.experimental_supported_tools = [];
    model.multi_agent_version = null;
  }

  return JSON.stringify(parsed);
}

function readCatalog(
  transport: AgentCliTransport,
  executable: string,
): Promise<string> {
  const [command, args] = agentCliCommand(executable, ["debug", "models"]);
  const env = scrubAgentCliEnv(process.env, transport.strippedEnvVars);

  return new Promise((resolve, reject) => {
    const child = execFile(
      command,
      args,
      { env, maxBuffer: 64 * 1024 * 1024 },
      (error, stdout) => {
        if (error != null) {
          reject(
            new Error(
              `could not read the Codex model catalog: ${error.message}`,
            ),
          );
        } else {
          resolve(stdout);
        }
      },
    );

    child.stdin?.end();
  });
}
