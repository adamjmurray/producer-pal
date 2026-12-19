// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

/**
 * Fixtures and the setup every ppal-context scenario shares.
 *
 * The project layer is a config value (`config.projectContext`), which the
 * runner reverts. The global and memory layers are files, which the runner
 * keeps in a scratch folder that starts empty for every scenario, so a
 * scenario only seeds what it needs, through the tool itself.
 */

import { type Client } from "@modelcontextprotocol/sdk/client/index.js";
import { extractToolResultText, parseToolResult } from "#evals/chat/mcp.ts";
import { CONNECT_MESSAGE } from "../../../helpers/seed-connect/seed-connect.ts";
import {
  type EvalScenario,
  type ScenarioRequirements,
} from "../../../types.ts";
import { clearClipSlots } from "../../clip/helpers/clip-turn-readers.ts";
import { TOOLS } from "#evals/shared/tool-names.ts";

/** Connect tool name (turn-0 connect assertion). */
export const TOOL_CONNECT = TOOLS.connect;

/** The context/memory tool under evaluation. */
export const TOOL_CONTEXT = TOOLS.context;

/** Standard turn-0 message that opens a connection to Live. */
export const MSG_CONNECT = CONNECT_MESSAGE;

/** The Live Set every context scenario shares, so they can reuse one open. */
export const CONTEXT_LIVE_SET = "basic-midi-4-track";

/** Lead is track 3 in basic-midi-4-track — a melodic (non-drum) track. */
export const LEAD_TRACK = 3;

/** Clip slot the clip-writing context scenarios fill (and clear in setup). */
export const LEAD_SLOT = `${LEAD_TRACK}/0`;

/** Small-model mode has no memory layer, so memory scenarios skip there. */
export const REQUIRES_MEMORY: ScenarioRequirements = { memory: true };

/** A memory entry to seed before a scenario runs. */
export interface SeedMemory {
  name: string;
  description: string;
  content: string;
}

/**
 * Build the `setup` for a context scenario: clear any `clearSlots` (which is
 * what lets these scenarios set `reuseLiveSet`), then seed the global document
 * and memory entries into the scenario's empty scratch folder.
 *
 * @param seed - What to seed
 * @param seed.global - Global context document to install for the run
 * @param seed.memories - Memory entries to install for the run
 * @param seed.clearSlots - Session clip slots to empty before the first turn
 * @returns The scenario's `setup` hook
 */
export function seedContext(seed: {
  global?: string;
  memories?: SeedMemory[];
  clearSlots?: string[];
}): Pick<EvalScenario, "setup"> {
  return {
    setup: async (mcpClient) => {
      if (seed.clearSlots?.length) {
        await clearClipSlots(mcpClient, seed.clearSlots);
      }

      if (seed.global != null && seed.global !== "") {
        await callContext(mcpClient, {
          action: "write",
          scope: "global",
          content: seed.global,
        });
      }

      for (const memory of seed.memories ?? []) {
        await callContext(mcpClient, {
          action: "write",
          scope: "memory",
          name: memory.name,
          description: memory.description,
          content: memory.content,
        });
      }
    },
  };
}

/**
 * Call ppal-context directly (the setup path, not the model's).
 *
 * @param mcpClient - The scenario's MCP client
 * @param args - Tool arguments
 * @returns The tool result's `content` string
 */
async function callContext(
  mcpClient: Client,
  args: Record<string, unknown>,
): Promise<string> {
  const result = await mcpClient.callTool({
    name: TOOL_CONTEXT,
    arguments: args,
  });
  const parsed = parseToolResult(extractToolResultText(result)) as {
    content?: string;
  };

  return parsed.content ?? "";
}
