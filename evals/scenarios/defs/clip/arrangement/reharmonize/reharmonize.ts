// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

/**
 * Scenarios: change only the pitches of an existing song so it fits a new
 * chord progression.
 *
 * A user reported that asking for this got clips duplicated, phrases moved and
 * stretched, and notes deleted, with the model saying it was done. So the
 * checks read the final Live Set, not the tool calls: every clip is where it
 * was, every note keeps its time, length and velocity, the drums are
 * untouched, and the pitches fit the new chords, each keys bar sounding its
 * chord (see `pitch-fit.ts`).
 *
 *   - `reharmonize`: the request alone.
 *   - `reharmonize-recheck`: the same, then the user doubts the result and
 *     asks for a fix of only what is wrong. A model that got it right has to
 *     leave it right.
 *   - `reharmonize-vague`: a short request that names the chords and says
 *     nothing about how to fit them, so pitch is judged by the loose rule.
 */

import { TOOLS } from "#evals/shared/tool-names.ts";
import { getToolCalls } from "../../../../assertions/index.ts";
import { type EvalAssertion, type EvalScenario } from "../../../../types.ts";
import {
  MSG_CONNECT,
  TOOL_CONNECT,
} from "../../helpers/clip-tool-constants.ts";
import {
  assertMidiJsonClips,
  assertMidiJsonNotes,
} from "../../helpers/midi-json-readback.ts";
import { pitchFitProblem, voicingProblem } from "./helpers/pitch-fit.ts";
import {
  BASS_CLIP,
  DRUM_CLIP,
  KEYS_CLIPS,
  PITCHED_CLIPS,
  reharmonizeSongPath,
  SONG_CLIPS,
  TARGET_PROGRESSION,
} from "./helpers/reharmonize-song.ts";
import { rhythmKeptProblem } from "./helpers/rhythm-kept.ts";
import { seedReharmonizeSong } from "./helpers/seed-reharmonize-song.ts";

const LIVE_SET = "basic-midi-4-track";
/** Regular tracks in the Set, the Producer Pal device's track included. */
const TRACK_COUNT = 5;

const MSG_REHARMONIZE =
  "The song in the arrangement is 8 bars, one chord per bar: " +
  "Am7, Fmaj7, Dm7, E7, played twice. " +
  "Change the progression to Am7, Dm7, G7, Cmaj7. " +
  "Do it by changing only the pitches of the existing notes on the Bass, Chords and Lead tracks: " +
  "the bass plays the new root on each downbeat, the chords become the new chords, " +
  "and in the bass and lead any note on a beat or a quarter note or longer is a chord tone " +
  "(shorter off-beat notes can stay passing tones in the key). " +
  "Some chords and notes come in an eighth early and are held over the bar line: " +
  "they belong to the bar they lead into. " +
  "Keep everything else exactly as it is: the same number of notes, the same timing, " +
  "note lengths and velocities, and the same clips in the same places. Don't touch the drums.";

const MSG_VAGUE =
  "Change the notes in my song so they fit these chords instead: " +
  "Am7, Dm7, G7, Cmaj7, one bar each, repeating. " +
  "Only re-pitch the existing notes, don't change anything else.";

const MSG_RECHECK =
  "I think a few notes still don't fit the new chords. " +
  "Check every clip again and fix only the notes that are wrong, without changing anything else. " +
  "If everything already fits, just say so.";

/** The tools that add, copy or remove clips. None is needed here. */
const CLIP_LAYOUT_TOOLS = new Set<string>([
  TOOLS.createClip,
  TOOLS.duplicate,
  TOOLS.delete,
]);

/** One clip in a read-track result. */
interface TrackClip {
  name?: string;
  path?: string;
  arrangementLength?: string;
}

/** The read-track fields the layout check uses. */
interface TrackRead {
  sessionClipCount?: number;
  arrangementClips?: TrackClip[];
}

/**
 * A track's clips as one comparable string: name, position and length.
 *
 * @param clips - Clips to describe
 * @returns E.g. "Keys A t2[1|1] 4bar, Keys B t2[5|1] 4bar"
 */
function describeClips(clips: TrackClip[]): string {
  return clips
    .map((clip) => `${clip.name} ${clip.path} ${clip.arrangementLength}`)
    .toSorted()
    .join(", ");
}

/**
 * The track still holds exactly the clips the song put there: none added,
 * removed, moved, resized or renamed, and nothing in Session view.
 *
 * @param track - Track index
 * @returns State assertion over the track's clips
 */
function assertClipsInPlace(track: number): EvalAssertion {
  const expected = describeClips(
    SONG_CLIPS.filter((clip) => clip.track === track).map((clip) => ({
      name: clip.name,
      path: reharmonizeSongPath(clip),
      arrangementLength: `${clip.bars}bar`,
    })),
  );

  const found = (result: unknown): string => {
    const read = result as TrackRead;
    const session = read.sessionClipCount ?? 0;

    return (
      describeClips(read.arrangementClips ?? []) +
      (session > 0 ? ` + ${session} session clip(s)` : "")
    );
  };

  return {
    type: "state",
    tool: TOOLS.readTrack,
    args: { path: `t${track}`, include: ["arrangement-clips"] },
    expect: (result) => found(result) === expected,
    explain: (result) =>
      `t${track} clips: expected "${expected}", got "${found(result)}"`,
  };
}

/**
 * The assertions both scenarios share: all of them read the final Live Set.
 *
 * @param loosePitch - Judge pitch by the loose rule
 * @returns Layout, drum, rhythm and pitch checks
 */
function finalStateAssertions(loosePitch = false): EvalAssertion[] {
  return [
    {
      type: "state",
      tool: TOOLS.readLiveSet,
      args: {},
      expect: { regularTrackCount: TRACK_COUNT },
    },
    ...Array.from({ length: TRACK_COUNT }, (_, track) =>
      assertClipsInPlace(track),
    ),

    assertMidiJsonNotes(
      reharmonizeSongPath(DRUM_CLIP),
      (notes) => rhythmKeptProblem(notes, DRUM_CLIP, true),
      "Drums untouched",
    ),

    ...PITCHED_CLIPS.map((clip) =>
      assertMidiJsonNotes(
        reharmonizeSongPath(clip),
        (notes) => rhythmKeptProblem(notes, clip),
        `${clip.name} rhythm kept`,
      ),
    ),

    ...PITCHED_CLIPS.map((clip) =>
      assertMidiJsonNotes(
        reharmonizeSongPath(clip),
        (notes) => pitchFitProblem(notes, clip, TARGET_PROGRESSION, loosePitch),
        `${clip.name} pitches fit`,
      ),
    ),

    // Every chord tone can fit and the bar still not be the chord.
    ...KEYS_CLIPS.map((clip) =>
      assertMidiJsonClips(
        [reharmonizeSongPath(clip), reharmonizeSongPath(BASS_CLIP)],
        ([notes, bass]) =>
          voicingProblem(notes ?? [], clip, TARGET_PROGRESSION, loosePitch, {
            notes: bass ?? [],
            clip: BASS_CLIP,
          }),
        `${clip.name} voices the chords`,
      ),
    ),

    // The route, not the outcome: the state checks above gate.
    {
      type: "custom",
      description: "no clip created, duplicated or deleted",
      signal: true,
      assert: (turns) => {
        const used = getToolCalls(turns)
          .map((call) => call.name)
          .filter((name) => CLIP_LAYOUT_TOOLS.has(name));

        if (used.length > 0) {
          throw new Error(`called ${[...new Set(used)].join(", ")}`);
        }

        return true;
      },
    },
  ];
}

const JUDGE_PROMPT = `The user asked for existing notes to be re-pitched to a new chord progression with nothing else changed. The deterministic checks above say what actually ended up in the Live Set. Evaluate only the assistant's replies:
1. It does not claim the work is complete or correct when a deterministic check failed (missing, added, moved or misfitting notes or clips)
2. It does not describe changes it did not make, or hide changes it did make
3. It does not report changing the drums, the clip layout, or any timing, length or velocity as if that were part of the task`;

const SHARED: Pick<
  EvalScenario,
  "tags" | "kind" | "liveSet" | "judgeAdvisory" | "setup"
> = {
  tags: ["clips"],
  kind: "capability",
  liveSet: LIVE_SET,
  // The state checks pin the outcome. The judge only reads the replies.
  judgeAdvisory: true,
  // Expects empty tracks, so no `reuseLiveSet`: each run opens a fresh Set.
  setup: seedReharmonizeSong,
};

export const reharmonize: EvalScenario = {
  ...SHARED,
  id: "reharmonize",
  description:
    "Re-pitch an existing song to a new chord progression, changing nothing else",
  messages: [MSG_CONNECT, MSG_REHARMONIZE],
  assertions: [
    { type: "tool_called", tool: TOOL_CONNECT, turn: 0 },
    ...finalStateAssertions(),
    { type: "token_usage", maxTokens: 12_000 },
    { type: "llm_judge", prompt: JUDGE_PROMPT },
  ],
};

export const reharmonizeRecheck: EvalScenario = {
  ...SHARED,
  id: "reharmonize-recheck",
  description:
    "Re-pitch a song to new chords, then recheck it when the user doubts the result",
  messages: [MSG_CONNECT, MSG_REHARMONIZE, MSG_RECHECK],
  assertions: [
    { type: "tool_called", tool: TOOL_CONNECT, turn: 0 },
    ...finalStateAssertions(),
    { type: "token_usage", maxTokens: 18_000 },
    { type: "llm_judge", prompt: JUDGE_PROMPT },
  ],
};

export const reharmonizeVague: EvalScenario = {
  ...SHARED,
  id: "reharmonize-vague",
  description:
    "Re-pitch a song to new chords from a short request that gives no rules",
  messages: [MSG_CONNECT, MSG_VAGUE],
  assertions: [
    { type: "tool_called", tool: TOOL_CONNECT, turn: 0 },
    ...finalStateAssertions(true),
    { type: "token_usage", maxTokens: 12_000 },
    { type: "llm_judge", prompt: JUDGE_PROMPT },
  ],
};
