// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

/**
 * Scenario: add a bass line to a scene that is already looping, in step with
 * the loop and without restarting it. Launching the scene restarts the drums
 * and the lead, and firing the clip plainly can bring it in halfway through
 * their two bars, so the model has to use a synced launch: create-clip's
 * `auto: "play-clip-synced"` or playback's `play-session-clips-synced`.
 */

import { getAllToolCalls, getToolCalls } from "../../../assertions/index.ts";
import { type EvalScenario, type ToolCall } from "../../../types.ts";
import { TOOLS } from "#evals/shared/tool-names.ts";
import { setupCall, stopPlayback } from "../mixing/listener-checks.ts";

const SCENE = "s0";
const BASS_SLOT = `t1/${SCENE}`;

export const syncedClipLaunch: EvalScenario = {
  id: "synced-clip-launch",
  tags: ["clips", "workflow"],
  description: "Bring a new clip in with a playing loop, restarting nothing",
  kind: "capability",
  liveSet: "basic-with-drum-and-lead-clips",
  // Small-model mode's create-clip has no `auto`.
  requires: { tools: [TOOLS.playback], params: ["auto"] },

  setup: async (client) => {
    await setupCall(client, TOOLS.playback, {
      action: "play-scene",
      path: SCENE,
    });
  },
  teardown: stopPlayback,

  messages: [
    "Connect to Ableton Live",
    "The drums and lead in scene 1 are looping right now. Add a 2-bar bass line on the Bass track in that scene and start it at the top of their loop. Don't restart what's already playing.",
  ],

  assertions: [
    { type: "tool_called", tool: TOOLS.connect, turn: 0 },

    {
      type: "custom",
      description: "starts the bass with a synced launch",
      assert: (turns) => getToolCalls(turns, 1).some(isSyncedLaunch),
    },
    {
      type: "custom",
      description: "launches nothing in a way that restarts or misses the loop",
      assert: (turns) => {
        const other = getAllToolCalls(turns, 1).find(isOtherLaunch);

        if (other != null) {
          throw new Error(`${other.name} ${JSON.stringify(other.args)}`);
        }

        return true;
      },
    },
    {
      type: "state",
      tool: TOOLS.readClip,
      args: { path: `t0/${SCENE},${BASS_SLOT},t3/${SCENE}` },
      expect: allSounding,
      explain: (result) =>
        `drums and lead should be playing, and the bass playing or queued: ${JSON.stringify(result)}`,
    },

    { type: "token_usage", maxTokens: 2_000 },
  ],
};

/**
 * @param call - A tool call
 * @returns True when it brings clips in at the playing clips' loop start
 */
function isSyncedLaunch(call: ToolCall): boolean {
  const { name, args } = call;

  return (
    (name === TOOLS.createClip && args.auto === "play-clip-synced") ||
    (name === TOOLS.playback && args.action === "play-session-clips-synced")
  );
}

/**
 * @param call - A tool call
 * @returns True when it launches clips or the transport any other way
 */
function isOtherLaunch(call: ToolCall): boolean {
  const { name, args } = call;
  const launches =
    (name === TOOLS.createClip && args.auto != null) ||
    (name === TOOLS.playback && String(args.action).startsWith("play-"));

  return launches && !isSyncedLaunch(call);
}

/**
 * The bass may still be queued (`triggered`) when this reads it, since a synced
 * launch waits for the loop to come round.
 * @param result - The drum, bass and lead clips, as read
 * @returns True when the drums and lead play and the bass plays or is queued
 */
function allSounding(result: unknown): boolean {
  if (!Array.isArray(result) || result.length !== 3) {
    return false;
  }

  const [drums, bass, lead] = result as {
    playing?: boolean;
    triggered?: boolean;
  }[];

  return (
    drums?.playing === true &&
    lead?.playing === true &&
    (bass?.playing === true || bass?.triggered === true)
  );
}
