// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

/**
 * Scenario: Create scene with tempo, play and stop
 */

import { type EvalScenario } from "../../../types.ts";
import { assertNamesTarget } from "../../path/path-assertions.ts";
import { TOOLS } from "#evals/shared/tool-names.ts";

const TOOL_PLAYBACK = TOOLS.playback;

export const sceneAndPlayback: EvalScenario = {
  id: "scene-and-playback",
  tags: ["workflow"],
  description: "Create scene with tempo, play and stop",
  kind: "regression",
  liveSet: "basic-midi-4-track",
  // The checks below pin the outcome. The judge only adds commentary they
  // can't anticipate — hallucinations, misleading prose, extra steps.
  judgeAdvisory: true,

  messages: [
    "Connect to Ableton Live",
    "Create a scene called 'Intro' with tempo 100",
    "Play that scene",
    "Now play the 4th scene instead",
    "Stop playback",
  ],

  assertions: [
    // Turn 0: Connection
    { type: "tool_called", tool: TOOLS.connect, turn: 0 },

    // Turn 1: Scene creation
    { type: "tool_called", tool: TOOLS.createScene, turn: 1 },

    // Turn 2: Play scene
    { type: "tool_called", tool: TOOL_PLAYBACK, turn: 2 },

    // Turn 3: Play a scene named by position, not by the id just created —
    // the case 2.2.0 added a bare 's3' path for.
    { type: "tool_called", tool: TOOL_PLAYBACK, turn: 3 },
    assertNamesTarget({
      turn: 3,
      tool: TOOL_PLAYBACK,
      action: "play-scene",
      params: ["id", "path", "sceneIndex"],
    }),

    // Turn 4: Stop playback
    { type: "tool_called", tool: TOOL_PLAYBACK, turn: 4 },

    { type: "response_contains", pattern: /intro/i, turn: 1 },
    { type: "response_contains", pattern: /play/i, turn: 2 },
    { type: "response_contains", pattern: /stop/i, turn: 4 },

    {
      type: "token_usage",
      maxTokens: 3_000,
    },

    {
      type: "llm_judge",
      prompt: `Evaluate if the assistant:
1. Created a scene named "Intro" with tempo 100 BPM
2. Played that scene
3. Then played the 4th scene instead
4. Stopped playback
5. Said in its replies that each step above was done`,
    },
  ],
};
