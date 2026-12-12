// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { MCP_URL } from "#evals/shared/mcp-url.ts";
import { type StatelessMcpServer } from "#src/mcp-server/helpers/http/stateless-mcp.ts";
import { type SavedConversation } from "./saved-conversation.ts";

/**
 * Answer a resumed conversation's tools as its scenario did. A scenario's
 * `toolOverrides` are code, so a saved file holds only the scenario's id; this
 * finds the scenario and starts the same proxy the trial talked to.
 *
 * @param saved - The loaded conversation
 * @returns The proxy to connect through, or null when the trial had none
 */
export async function startResumeToolOverrides(
  saved: SavedConversation,
): Promise<StatelessMcpServer | null> {
  if (saved.scenarioId == null) {
    return null;
  }

  // Loaded only now: it pulls in every scenario definition.
  const [{ allScenarios }, { startToolOverrideProxy }] = await Promise.all([
    import("#evals/scenarios/load-scenarios/all-scenarios.ts"),
    import("#evals/scenarios/run-scenario/tool-override-proxy.ts"),
  ]);
  const scenario = allScenarios.find((s) => s.id === saved.scenarioId);

  if (scenario == null) {
    console.warn(
      `Scenario "${saved.scenarioId}" no longer exists: its tool overrides, if it had any, are not applied.`,
    );

    return null;
  }

  if (scenario.toolOverrides == null) {
    return null;
  }

  return await startToolOverrideProxy(
    MCP_URL,
    scenario.toolOverrides,
    saved.config.smallModelMode === true,
  );
}
