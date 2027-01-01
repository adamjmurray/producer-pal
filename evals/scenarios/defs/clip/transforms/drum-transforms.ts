// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

/**
 * Scenario: Apply various transforms to drum clip notes (velocity ramp,
 * LFO, randomization) targeting specific instruments by pitch.
 */

import { type EvalScenario } from "../../../types.ts";
import { assertNotesRead } from "../helpers/clip-note-assertions.ts";
import {
  getLastTransforms,
  getTransforms,
} from "../helpers/clip-turn-readers.ts";
import { DRUM_CLIP, LIVE_SET } from "./helpers/note-ops-clips.ts";
import { TOOLS } from "#evals/shared/tool-names.ts";
import { selectAssignmentNotes } from "#src/notation/transform/helpers/assignment-note-selection.ts";
import { findFunctionName } from "#src/notation/transform/helpers/find-function.ts";
import { isNoteOp } from "#src/notation/transform/helpers/transform-evaluation.ts";
import { tryParseTransform } from "#src/notation/transform/transform-evaluator.ts";

const TOOL_UPDATE_CLIP = TOOLS.updateClip;

/**
 * Extract the selector portion (before the first ":") of a transforms string
 * and assert it targets the expected pitch. Pass one call's transforms
 * (`getLastTransforms`): in a joined turn the first selector may be a draft
 * that a later call fixed.
 * @param transforms - Raw transforms string from the update-clip call
 * @param pitch - Pitch the selector must reference (e.g. /Ab1/)
 * @param label - Human-readable pitch label for error messages
 * @returns The selector substring
 */
function selectorTargeting(
  transforms: string,
  pitch: RegExp,
  label: string,
): string {
  const colonIdx = transforms.indexOf(":");

  if (colonIdx === -1) {
    throw new Error(`missing selector (no ":"): ${transforms}`);
  }

  const selector = transforms.slice(0, colonIdx);

  if (!pitch.test(selector)) {
    throw new Error(`${label} not in selector: ${selector}`);
  }

  return selector;
}

/**
 * The closed hats, either way a model spells the pitch. `G#1` and `Ab1` are the
 * same key and the parser takes both — luna wrote `G#1` and the transform
 * landed (`transformed: 8`), so grading one spelling fails a working call.
 */
const HAT = /Ab1|G#1/;

/** MIDI pitch of the closed hats (Ab1). */
const HAT_PITCH = 44;

/** Where the crescendo starts (2|3), in beats from the clip start. */
const CRESCENDO_START = 6;

/** The functions that count as an LFO. */
const WAVEFORMS: ReadonlySet<string> = new Set(["sin", "cos", "tri", "saw"]);

/**
 * Assert the LFO lines hit every hat before the crescendo, and no velocity line
 * hits any other note. Runs the tool's own note selection on the drum clip, so
 * any spelling of the range counts.
 * @param transforms - Raw transforms string from the update-clip call
 */
function assertLfoOnHatsBeforeCrescendo(transforms: string): void {
  const written = new Set<number>();
  const modulated = new Set<number>();

  for (const line of tryParseTransform(transforms, 4, 4)) {
    if (isNoteOp(line) || line.parameter !== "velocity") {
      continue;
    }

    const isLfo = findFunctionName(line.expression, WAVEFORMS) != null;
    const { indices } = selectAssignmentNotes(
      line,
      line.pitchRange ?? null,
      DRUM_CLIP,
      4,
      4,
      { start: 0, end: 8 },
    );

    for (const index of indices) {
      written.add(index);

      if (isLfo) {
        modulated.add(index);
      }
    }
  }

  let missed = 0;
  let extra = 0;

  for (const [i, note] of DRUM_CLIP.entries()) {
    const isTarget =
      note.pitch === HAT_PITCH && note.start_time < CRESCENDO_START;

    if (isTarget && !modulated.has(i)) {
      missed++;
    } else if (!isTarget && written.has(i)) {
      extra++;
    }
  }

  if (missed > 0 || extra > 0) {
    throw new Error(
      `LFO should hit every hat before 2|3 and nothing else: missed ${missed} of those hats, hit ${extra} other notes: ${transforms}`,
    );
  }
}

/** The snare pitch. E has no enharmonic a model would reach for. */
const SNARE = /E1/;

export const drumTransforms: EvalScenario = {
  id: "drum-transforms",
  tags: ["transforms"],
  description: "Apply velocity transforms to drum clip notes",
  kind: "capability",
  requires: { transforms: true },
  liveSet: LIVE_SET,

  messages: [
    "Connect to Ableton Live",
    "Find the drum clip in the first scene and read the notes",
    // Brevity is about the transform (the terse answer, versus velocity-shaping),
    // not the selector: a whole-bar selector misses the requested range.
    "Add a crescendo to the hats in the last two beats of the last bar, and only those two beats: very quiet to max volume. Use one short transform.",
    "Apply a velocity LFO to the hats before the crescendo",
    "Use a transform to slightly randomize the snare velocities. Lock a value into each hit so it plays back the same way every time.",
  ],

  assertions: [
    // Turn 0: Connection
    { type: "tool_called", tool: TOOLS.connect, turn: 0 },

    // Turn 1: Clips found and notes read
    assertNotesRead(1),

    // Turn 2: Velocity crescendo on hats in last two beats
    { type: "tool_called", tool: TOOL_UPDATE_CLIP, turn: 2 },

    {
      type: "custom",
      description:
        "crescendo uses velocity ramp scoped to hats in last 2 beats",
      assert: (turns) => {
        const transforms = getLastTransforms(turns, 2, TOOL_UPDATE_CLIP);
        const selector = selectorTargeting(
          transforms,
          HAT,
          "the hats (Ab1/G#1)",
        );

        // "The last two beats" ends where bar 2 does. Every spelling counts:
        // closed `2|3-2|4.75`, or half-open ("up to, not including") `<3|1`
        // or `<2|5` (beat 5 of a 4/4 bar is the next bar's downbeat).
        if (!/2\|3-(2\|4\.75|<3\|1|<2\|5)/.test(selector)) {
          throw new Error(
            `time range should cover 2|3 to the end of bar 2: ${selector}`,
          );
        }

        // velocity = ramp(start, end) where start < 50 and end > 120
        const rampMatch = /velocity\s*=\s*ramp\(\s*(\d+)\s*,\s*(\d+)\s*\)/.exec(
          transforms,
        );

        if (!rampMatch) {
          throw new Error(
            `expected velocity = ramp(start, end): ${transforms}`,
          );
        }

        const start = Number(rampMatch[1]);
        const end = Number(rampMatch[2]);

        if (start >= 50) {
          throw new Error(`ramp start ${start} should be < 50 (very quiet)`);
        }

        if (end <= 120) {
          throw new Error(`ramp end ${end} should be > 120 (max volume)`);
        }

        return true;
      },
    },

    // Turn 3: Velocity LFO on hats, time-scoped before the crescendo
    { type: "tool_called", tool: TOOL_UPDATE_CLIP, turn: 3 },

    {
      type: "custom",
      description: "LFO targets hats before the crescendo, no ramp re-applied",
      assert: (turns) => {
        const transforms = getLastTransforms(turns, 3, TOOL_UPDATE_CLIP);

        selectorTargeting(transforms, HAT, "the hats (Ab1/G#1)");

        // Must use a waveform function on velocity (= or += both valid)
        if (!/velocity\s*\+?=\s*.*\b(sin|cos|tri|saw)\b/.test(transforms)) {
          throw new Error(
            `expected velocity [+]= ... waveform(): ${transforms}`,
          );
        }

        // The waveform argument has to vary per note. `sin(2)` is a constant —
        // it flattens every hit to one velocity, the opposite of an LFO, and
        // models do write it after a first attempt errors out.
        const waveformArg = /\b(?:sin|cos|tri|saw)\(([^)]*)\)/.exec(transforms);
        const waveformExpr = waveformArg?.[1] ?? "";

        if (waveformArg && !/[a-z]/i.test(waveformExpr)) {
          throw new Error(
            `waveform argument '${waveformExpr}' is constant — an LFO has to vary per note: ${transforms}`,
          );
        }

        assertLfoOnHatsBeforeCrescendo(transforms);

        // Should not re-apply the ramp from turn 2, in any call this turn
        const allTransforms = getTransforms(turns, 3, TOOL_UPDATE_CLIP);

        if (/ramp\(/i.test(allTransforms)) {
          throw new Error(
            `should not re-apply ramp from turn 2: ${allTransforms}`,
          );
        }

        return true;
      },
    },

    // Turn 4: Random snare velocities
    { type: "tool_called", tool: TOOL_UPDATE_CLIP, turn: 4 },

    {
      type: "custom",
      description:
        "snare randomization bakes a fixed rand() value into each snare",
      assert: (turns) => {
        const transforms = getLastTransforms(turns, 4, TOOL_UPDATE_CLIP);

        // Must target snare pitch (E1 in this drum rack)
        selectorTargeting(transforms, SNARE, "E1 (snare)");

        // `vA-B` is wrong HERE and only here: it sets Live's velocity_deviation,
        // which re-rolls on every playback, and the prompt asks for a value
        // locked into each note. `velocity-shaping` grades the other direction.
        // Check it before rand() so the failure names the real reason instead
        // of reading as "no rand()".
        if (/\bv\d+-\d+\b/.test(transforms)) {
          throw new Error(
            `vA-B re-randomizes on every playback; the prompt asks for a fixed value per hit: ${transforms}`,
          );
        }

        // Any rand() on velocity passes. Jitter added to the current value and
        // a pick from an absolute range are both fine — the prompt doesn't say,
        // and every snare here is v100 so neither loses anything. `random()` is
        // a documented alias.
        if (!/velocity\s*[-+*/]?=\s*.*\b(?:rand|random)\(/.test(transforms)) {
          throw new Error(
            `expected velocity randomized with rand(): ${transforms}`,
          );
        }

        return true;
      },
    },

    // Response checks
    { type: "response_contains", pattern: /notes|clip/i, turn: 1 },
    { type: "response_contains", pattern: /crescendo|ramp|velocity/i, turn: 2 },
    { type: "response_contains", pattern: /lfo|wave/i, turn: 3 },
    { type: "response_contains", pattern: /random|snare/i, turn: 4 },

    // Token usage
    { type: "token_usage", maxTokens: 11_000 },
  ],
};
