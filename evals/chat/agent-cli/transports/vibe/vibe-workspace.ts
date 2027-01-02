// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

/**
 * The project config that isolates a Mistral Vibe CLI run.
 *
 * `vibe` takes its system prompt and tool filter as flags, but an MCP server
 * only from config. A `.vibe/config.toml` in the working directory is merged
 * over the user's own, so theirs is never touched.
 */

import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { evalMcpHeadersToml } from "#evals/chat/eval-mcp-headers.ts";
import {
  type AgentCliPrepareInput,
  type AgentCliTransport,
} from "../../agent-cli-transport.ts";

/**
 * Not `producer-pal`: a user who installed Producer Pal in Vibe already has a
 * server by that name, and the tool filter has to tell the two apart.
 */
export const VIBE_MCP_SERVER = "producer-pal-eval";

/** Where `--output-dir` writes `export.json`, inside the working directory. */
export const VIBE_EXPORT_DIR = "export";

/**
 * `--enabled-tools` matches `<server>_<tool>` with every hyphen an underscore.
 * In headless mode every tool it doesn't match is denied.
 */
const SESSION_TOOLS = `${VIBE_MCP_SERVER.replaceAll("-", "_")}_*`;

/** Matches nothing, which leaves a judge with no tool it may run. */
const NO_TOOLS = "no-tools";

/**
 * Write the project config for one session or judge call.
 *
 * @param _transport - Unused; the contract passes it
 * @param workingDir - The call's temporary working directory
 * @param input - The MCP URL, for a session
 * @returns Arguments that load the config and filter the tools
 */
export async function prepareVibeWorkspace(
  _transport: AgentCliTransport,
  workingDir: string,
  input: AgentCliPrepareInput,
): Promise<string[]> {
  const configDir = join(workingDir, ".vibe");

  await mkdir(configDir, { recursive: true });
  await writeFile(
    join(configDir, "config.toml"),
    vibeConfig(input.mcpUrl, input.sampleAudio),
    "utf8",
  );

  return [
    // An untrusted folder's config is ignored.
    "--trust",
    "--enabled-tools",
    input.mcpUrl == null ? NO_TOOLS : SESSION_TOOLS,
    "--output-dir",
    join(workingDir, VIBE_EXPORT_DIR),
  ];
}

/**
 * Build the project `config.toml`.
 *
 * @param mcpUrl - Producer Pal's MCP endpoint; absent for a judge call
 * @param sampleAudio - Whether the session turns sample audio on
 * @returns The config text
 */
export function vibeConfig(mcpUrl?: string, sampleAudio?: boolean): string {
  const lines = ["include_project_context = false", "enable_subagents = false"];

  if (mcpUrl != null) {
    lines.push(
      "",
      "[[mcp_servers]]",
      `name = ${JSON.stringify(VIBE_MCP_SERVER)}`,
      'transport = "streamable-http"',
      `url = ${JSON.stringify(mcpUrl)}`,
      `headers = ${evalMcpHeadersToml(sampleAudio)}`,
    );
  }

  return `${lines.join("\n")}\n`;
}
