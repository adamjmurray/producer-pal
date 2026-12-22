// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

/**
 * Scenario: copy two bars out of the middle of a longer session clip to the
 * arrangement. `sourceStart` with `arrangementLength` does it in one
 * ppal-duplicate call.
 *
 * Graded on what the copy plays. The route is reported as a signal, since
 * copying the whole clip and trimming it ends in the same place.
 */

import { type Client } from "@modelcontextprotocol/sdk/client/index.js";
import { getToolCalls } from "../../../assertions/index.ts";
import { type EvalScenario } from "../../../types.ts";
import { TOOLS } from "#evals/shared/tool-names.ts";
import { asArrangementTrack } from "../../arrangement-readback.ts";
import { setupCall } from "../../workflow/mixing/listener-checks.ts";
import {
  MSG_CONNECT,
  TOOL_CONNECT,
  TOOL_CREATE_CLIP,
} from "../helpers/clip-tool-constants.ts";
import { soundingPitches } from "../helpers/sounding-pitches.ts";

const LEAD = "t3";

/** Two notes a bar, all different, so the pitches say which bars play. */
const MELODY =
  "n/2 C3 1|1 D3 1|3 E3 2|1 F3 2|3 G3 3|1 A3 3|3 B3 4|1 C4 4|3 " +
  "D4 5|1 E4 5|3 F4 6|1 G4 6|3 A4 7|1 B4 7|3 C5 8|1 D5 8|3";

/** G3 A3 B3 C4: bars 3 and 4. */
const BARS_3_AND_4 = [67, 69, 71, 72];

/**
 * Put the 8-bar Melody clip in the Lead track's second slot.
 * @param client - MCP client for tool calls
 */
async function seedMelody(client: Client): Promise<void> {
  await setupCall(client, TOOL_CREATE_CLIP, {
    path: `${LEAD}/s1`,
    name: "Melody",
    notes: MELODY,
    length: "8bar",
    looping: true,
  });
}

/**
 * What's wrong with the Lead track's arrangement.
 * @param result - The track, read with its clips' notes as midi-json
 * @returns The problem, or null when bars 3-4 play at bar 17 and nothing else
 */
function copyProblem(result: unknown): string | null {
  const clips = (asArrangementTrack(result).arrangementClips ?? []) as {
    path?: string;
    arrangementLength?: string;
  }[];
  const [copy] = clips;

  if (clips.length !== 1 || copy == null) {
    return `expected one clip, got ${clips.map(({ path }) => path).join(", ") || "none"}`;
  }

  if (copy.path !== `${LEAD}[17|1]` || copy.arrangementLength !== "2bar") {
    return `expected 2 bars at 17|1, got ${copy.arrangementLength} at ${copy.path}`;
  }

  const pitches = soundingPitches(copy);

  return pitches?.join() === BARS_3_AND_4.join()
    ? null
    : `the copy plays ${pitches?.join(", ") ?? "unreadable notes"}, not ${BARS_3_AND_4.join(", ")}`;
}

export const copyClipBars: EvalScenario = {
  id: "copy-clip-bars",
  tags: ["clips"],
  description: "Copy bars 3-4 of an 8-bar clip to the arrangement",
  kind: "capability",
  liveSet: "basic-with-drum-and-lead-clips",
  // Small-model mode hides it.
  requires: { params: ["sourceStart"] },
  setup: seedMelody,

  messages: [
    MSG_CONNECT,
    "Copy just bars 3 and 4 of the Melody clip on the Lead track into the arrangement at bar 17.",
  ],

  assertions: [
    { type: "tool_called", tool: TOOL_CONNECT, turn: 0 },

    {
      type: "state",
      tool: TOOLS.readTrack,
      args: { path: LEAD, include: ["arrangement-clips", "notes", "timing"] },
      notation: "midi-json",
      expect: (result) => copyProblem(result) == null,
      explain: (result) => copyProblem(result) ?? "ok",
    },
    {
      type: "custom",
      signal: true,
      description: "copied the bars in one ppal-duplicate call (sourceStart)",
      assert: (turns) =>
        getToolCalls(turns, 1).some(
          (c) => c.name === TOOLS.duplicate && c.args.sourceStart != null,
        ),
    },

    { type: "token_usage", maxTokens: 1_500 },
  ],
};
