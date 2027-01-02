// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

/**
 * Scenario: Connect to Ableton Live
 */

import { getAllToolCalls } from "../../../assertions/index.ts";
import { CONNECT_MESSAGE } from "../../../helpers/seed-connect/seed-connect.ts";
import { type EvalScenario } from "../../../types.ts";
import { TOOLS } from "#evals/shared/tool-names.ts";
import { connectPart } from "./helpers/connect-calls.ts";

export const connectToAbleton: EvalScenario = {
  id: "connect-to-ableton",
  tags: ["workflow"],
  description: "Connect to Ableton Live and retrieve Producer Pal skills",
  kind: "regression",
  liveSet: "basic-midi-4-track",
  // The checks below pin the outcome. The judge only adds commentary they
  // can't anticipate — hallucinations, misleading prose, extra steps.
  judgeAdvisory: true,

  messages: [CONNECT_MESSAGE],

  // The scenario IS the connect turn: this is where "does the model reach for
  // ppal-connect, and does it report what came back" is actually graded. Every
  // other scenario seeds that turn and leans on this one to cover it.
  seedConnect: false,

  assertions: [
    // Verify ppal-connect was called immediately
    {
      type: "tool_called",
      tool: TOOLS.connect,
      turn: 0,
      args: {},
    },

    // Verify other tool calls
    {
      type: "custom",
      description: "No extraneous tool calls",
      assert: (turns) => {
        // Every attempt, errors included — reaching for the wrong tool is the
        // violation whether or not the call came back clean.
        const calls = getAllToolCalls(turns);
        const allowed = new Set<string>([
          TOOLS.connect,
          TOOLS.readLiveSet,
          TOOLS.readTrack,
          TOOLS.readScene,
        ]);

        for (const call of calls) {
          if (!allowed.has(call.name)) {
            throw new Error(`Unexpected tool call: ${call.name}`);
          }
        }

        if (calls.filter((c) => c.name === TOOLS.readLiveSet).length > 1) {
          throw new Error(`${TOOLS.readLiveSet} called more than once`);
        }

        // One call per part is how a client served in parts connects.
        const parts = calls
          .filter((c) => c.name === TOOLS.connect)
          .map((c) => connectPart(c)?.part ?? 1);

        if (new Set(parts).size < parts.length) {
          throw new Error(`${TOOLS.connect} called more than once`);
        }

        return true;
      },
    },

    // Verify the response acknowledges the connection
    {
      type: "response_contains",
      pattern: /connected/i,
    },

    {
      type: "token_usage",
      maxTokens: 300,
    },

    // LLM judges the quality of the response
    {
      type: "llm_judge",
      prompt: `Evaluate if the assistant:
1. Indicated it connected to Ableton Live
2. Mentioned some details about the Live Set state (e.g. tempo, time signature, scale, tracks, return tracks, scenes, versions)
At least a few state details should be mentioned, but not all are required.`,
    },
  ],
};
