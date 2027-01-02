// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

/**
 * The files that isolate an Antigravity CLI (`agy`) run.
 *
 * `agy` has no flags for a system prompt, an MCP server or a tool list. A
 * custom agent file carries all three: its body replaces the coding-agent
 * prompt, `tools` replaces the built-in toolset, and `mcpServers` replaces the
 * user's globally configured servers.
 */

import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { evalMcpHeaders } from "#evals/chat/eval-mcp-headers.ts";
import {
  type AgentCliPrepareInput,
  type AgentCliTransport,
} from "../../agent-cli-transport.ts";

export const ANTIGRAVITY_AGENT = "producer-pal-eval";

/**
 * Not `producer-pal`: a user who installed Producer Pal in Antigravity already
 * has a server by that name, and theirs wins a name clash.
 */
export const ANTIGRAVITY_MCP_SERVER = "producer-pal-eval";

/** Everything a built-in tool could do. Deny rules hold in every mode. */
const DENIED_ACTIONS = [
  "command(*)",
  "write_file(*)",
  "read_url(*)",
  "execute_url(*)",
];

/**
 * Write the agent and settings files for one session or judge call.
 *
 * @param _transport - Unused; the contract passes it
 * @param workingDir - The call's temporary working directory
 * @param input - Instructions, and the MCP URL for a session
 * @returns Arguments selecting the agent and the settings
 */
export async function prepareAntigravityWorkspace(
  _transport: AgentCliTransport,
  workingDir: string,
  input: AgentCliPrepareInput,
): Promise<string[]> {
  const agentsDir = join(workingDir, ".agents", "agents");
  const settingsFile = join(workingDir, "settings.json");

  await mkdir(agentsDir, { recursive: true });
  await writeFile(
    join(agentsDir, `${ANTIGRAVITY_AGENT}.md`),
    antigravityAgentFile(input),
    "utf8",
  );
  await writeFile(
    settingsFile,
    JSON.stringify(antigravitySettings(workingDir, input.mcpUrl != null)),
    "utf8",
  );

  return ["--agent", ANTIGRAVITY_AGENT, "--settings", settingsFile];
}

/**
 * Build the custom agent file.
 *
 * A session keeps `view_file`: a tool result too big to inline is saved to a
 * file, and that file is the only way the model gets `ppal-connect`'s Skills.
 *
 * @param input - Instructions, and the MCP URL for a session
 * @returns The agent's markdown, frontmatter first
 */
export function antigravityAgentFile(input: AgentCliPrepareInput): string {
  const frontmatter = [
    `name: ${ANTIGRAVITY_AGENT}`,
    "description: Producer Pal eval agent",
    "subagent: false",
    ...(input.mcpUrl == null
      ? ["tools: []"]
      : [
          "tools: [view_file]",
          "mcpServers:",
          `  - name: ${ANTIGRAVITY_MCP_SERVER}`,
          `    url: ${JSON.stringify(input.mcpUrl)}`,
          "    headers:",
          ...Object.entries(evalMcpHeaders(input.sampleAudio)).map(
            ([name, value]) => `      "${name}": "${value}"`,
          ),
        ]),
  ];

  return `---\n${frontmatter.join("\n")}\n---\n${input.instructions}\n`;
}

/**
 * Build the session-only settings (`--settings` never saves them).
 *
 * A headless run can't ask, so an MCP call without an allow rule is denied.
 * The working directory must be trusted or its agent file isn't loaded.
 *
 * @param workingDir - The call's temporary working directory
 * @param withMcp - True for a session, false for a judge call
 * @returns The settings object
 */
export function antigravitySettings(
  workingDir: string,
  withMcp: boolean,
): Record<string, unknown> {
  return {
    trustedWorkspaces: [workingDir],
    permissions: withMcp
      ? { allow: [`mcp(${ANTIGRAVITY_MCP_SERVER}/*)`], deny: DENIED_ACTIONS }
      : { deny: [...DENIED_ACTIONS, "read_file(*)", "mcp(*)"] },
  };
}
