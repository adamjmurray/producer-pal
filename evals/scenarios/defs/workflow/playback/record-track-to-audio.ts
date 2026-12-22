// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

/**
 * Scenario: record four bars of a MIDI track's sound onto a new audio track.
 * It takes an audio track fed by the Lead track, armed, and a recording that
 * stops by itself at the end of the range.
 *
 * Live refuses to record from a tool while its Count-In preference is on, so
 * that has to be None on the machine running this.
 */

import {
  getToolCalls,
  parsedToolResult,
  requireSuccessfulToolCall,
} from "../../../assertions/index.ts";
import {
  type EvalScenario,
  type EvalTurnResult,
  type ToolCall,
} from "../../../types.ts";
import { TOOLS } from "#evals/shared/tool-names.ts";
import { durationToAbletonBeats } from "#src/notation/barbeat/time/barbeat-time.ts";
import { argText, setupCall, stopPlayback } from "../mixing/listener-checks.ts";

const LEAD = "t3";

/** Bars 1-4 in 4/4, and how far past the end a take may run: Live stops late. */
const TAKE_BEATS = 16;
const LATE_STOP_BEATS = 1;

/** What the check reads off the new track. */
interface RecordedTrack {
  type?: string;
  arrangementClips?: { path?: string; arrangementLength?: string }[];
  inputRoutingType?: { name?: string };
}

export const recordTrackToAudio: EvalScenario = {
  id: "record-track-to-audio",
  tags: ["clips", "workflow"],
  description: "Record a bar range of a MIDI track onto a new audio track",
  kind: "capability",
  liveSet: "basic-with-drum-and-lead-clips",
  requires: { tools: [TOOLS.playback, TOOLS.createTrack, TOOLS.updateTrack] },

  setup: async (client) => {
    // The Set opens with session clips playing. Stopped, only the Lead's
    // arrangement clip sounds.
    await setupCall(client, TOOLS.playback, {
      action: "stop-all-session-clips",
    });
    await setupCall(client, TOOLS.playback, { action: "stop" });
    await setupCall(client, TOOLS.createClip, {
      path: `${LEAD}[1|1]`,
      notes: "n/2 A2 1|1 C3 1|3 E3 2|1 D3 2|3 F3 3|1 E3 3|3 C3 4|1 A2 4|3",
      length: "4bar",
    });
  },
  teardown: stopPlayback,

  messages: [
    "Connect to Ableton Live",
    "Record bars 1 to 4 of the Lead track in my arrangement as audio, onto a new audio track.",
  ],

  assertions: [
    { type: "tool_called", tool: TOOLS.connect, turn: 0 },

    {
      type: "custom",
      description: "records with an end to stop at",
      assert: (turns) => getToolCalls(turns, 1).some(recordsToAnEnd),
    },
    {
      type: "state",
      tool: TOOLS.readTrack,
      args: (turns) => ({
        id: createdTrackId(turns),
        include: ["arrangement-clips", "timing", "routings"],
      }),
      expect: (result) => recordingProblem(result) == null,
      explain: (result) => recordingProblem(result) ?? "ok",
    },
    {
      type: "state",
      tool: TOOLS.readLiveSet,
      args: {},
      expect: (result) =>
        (result as { isPlaying?: boolean }).isPlaying !== true,
      explain: () => "Live was left playing at the end",
    },

    { type: "token_usage", maxTokens: 2_500 },
  ],
};

/**
 * @param call - A tool call
 * @returns True when it records into the arrangement and stops by itself
 */
function recordsToAnEnd(call: ToolCall): boolean {
  const { name, args } = call;

  return (
    name === TOOLS.playback &&
    args.action === "play-arrangement" &&
    args.record === true &&
    (argText(args.endTime) !== "" || argText(args.endAfter) !== "")
  );
}

/**
 * The id of the track the model made, which stays good wherever the track is.
 * @param turns - The run's turns
 * @returns The id
 */
function createdTrackId(turns: EvalTurnResult[]): string {
  const result = parsedToolResult(
    requireSuccessfulToolCall(turns, 1, TOOLS.createTrack),
  ) as unknown;
  const [track] = (Array.isArray(result) ? result : [result]) as {
    id?: unknown;
  }[];

  return String(track?.id);
}

/**
 * What's wrong with the recording.
 * @param result - The new track, as read
 * @returns The problem, or null when it holds bars 1-4 of the Lead
 */
function recordingProblem(result: unknown): string | null {
  const track = result as RecordedTrack;
  const clips = track.arrangementClips ?? [];
  const input = track.inputRoutingType?.name ?? "nothing";

  if (track.type !== "audio") {
    return `the new track is ${track.type ?? "missing"}, not audio`;
  }

  // Resampling records the whole mix, which here is the Lead alone.
  if (!/lead|resampling/i.test(input)) {
    return `the new track records from ${input}, not the Lead`;
  }

  const [take] = clips;
  const beats = durationToAbletonBeats(take?.arrangementLength ?? "0bar", 4, 4);

  return clips.length === 1 &&
    take?.path?.endsWith("[1|1]") === true &&
    beats >= TAKE_BEATS &&
    beats < TAKE_BEATS + LATE_STOP_BEATS
    ? null
    : `expected one take of bars 1-4, got ${JSON.stringify(clips)}`;
}
