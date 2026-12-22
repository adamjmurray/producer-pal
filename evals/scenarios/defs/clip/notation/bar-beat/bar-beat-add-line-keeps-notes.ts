// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

/**
 * Scenario: add a one-per-beat line to a clip that already has notes, and keep
 * them.
 *
 * The line sits on the same beats as the Lead's own bar 1, so a model that
 * writes it as `E4 F4 G4 A4 1|1,2,3,4` lands a chord on every beat and is told
 * so on the clip's entry. The fix must remove only the extra notes: clearing
 * the clip, or bar 1, drops the Lead's own line. Rewriting every note as it was
 * is fine — only the end state is graded.
 */

import { type EvalScenario } from "../../../../types.ts";
import {
  clipStateAssertion,
  type ExpectedNote,
  notesMatch,
} from "../../helpers/clip-note-assertions.ts";
import { LEAD_TRACK } from "../../helpers/clip-scenario-builders.ts";
import {
  MSG_CONNECT,
  TOOL_CONNECT,
  TOOL_UPDATE_CLIP,
} from "../../helpers/clip-tool-constants.ts";

/** The Lead clip as saved (basic-with-drum-and-lead-clips-spec.md). */
const LEAD_NOTES: ExpectedNote[] = [
  { pitch: 57, start: 0, duration: 1 },
  { pitch: 60, start: 1, duration: 1 },
  { pitch: 62, start: 2, duration: 1 },
  { pitch: 64, start: 3, duration: 1 },
  { pitch: 65, start: 4, duration: 0.5 },
  { pitch: 62, start: 4.5, duration: 0.5 },
  { pitch: 64, start: 5, duration: 0.5 },
  { pitch: 60, start: 5.5, duration: 0.5 },
  { pitch: 62, start: 6, duration: 0.5 },
  { pitch: 60, start: 6.5, duration: 0.5 },
  { pitch: 59, start: 7, duration: 0.5 },
  { pitch: 55, start: 7.5, duration: 0.5 },
];

/** E4 F4 G4 A4 (C3 is 60 here), a quarter note on each beat of bar 1. */
const ADDED_LINE: ExpectedNote[] = [76, 77, 79, 81].map((pitch, beat) => ({
  pitch,
  start: beat,
  duration: 1,
}));

export const barBeatAddLineKeepsNotes: EvalScenario = {
  id: "bar-beat-add-line-keeps-notes",
  description:
    "Add a one-per-beat line over a clip's existing notes without losing them",
  kind: "capability",
  tags: ["notation"],
  requires: { brackets: true },
  liveSet: "basic-with-drum-and-lead-clips",
  messages: [
    MSG_CONNECT,
    "In the Lead clip in scene 1, add a high line over bar 1: E4, F4, G4, A4 as quarter notes, one per beat. Keep the notes that are already there.",
  ],
  assertions: [
    { type: "tool_called", tool: TOOL_CONNECT, turn: 0 },
    { type: "tool_called", tool: TOOL_UPDATE_CLIP, turn: 1 },
    clipStateAssertion(`${LEAD_TRACK}/0`, "4/4", (events) =>
      notesMatch(events, [...LEAD_NOTES, ...ADDED_LINE]),
    ),
  ],
};
