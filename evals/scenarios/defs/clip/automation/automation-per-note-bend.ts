// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

/**
 * Scenario: bend one pitch of the Lead clip and leave the rest alone. Track
 * pitch bend moves every note, so the model has to add a PPal MPE Adapter and
 * automate that pitch's Bend parameter, in semitones. Nothing in the request
 * names the device.
 */

import { TOOLS } from "#evals/shared/tool-names.ts";
import { type EvalScenario } from "../../../types.ts";
import { MSG_CONNECT, TOOL_CONNECT } from "../helpers/clip-tool-constants.ts";
import {
  assertEnvelopeWriteLanded,
  assertLeadEnvelopes,
  envelopeValues,
  MIN_RAMP_SHARE,
  parameterNames,
  rampShareOfRise,
  sortEnvelopes,
  TOOL_READ_CLIP,
  TOOL_UPDATE_CLIP,
} from "./helpers/clip-envelope-readback.ts";
import { ON_BARE_LEAD_CLIP } from "./helpers/seed-clip-envelopes.ts";

/** A device anywhere on the Lead track. */
const ON_LEAD_TRACK = /^t3\//;

/** Semitones asked for, and how far off the envelope's end may land. */
const BEND = 2;
const TOLERANCE = 0.25;

export const automationPerNoteBend: EvalScenario = {
  ...ON_BARE_LEAD_CLIP,
  id: "automation-per-note-bend",
  description:
    "Bend one pitch of a clip with the MPE adapter, in semitones, unprompted",
  requires: {
    tools: [TOOL_READ_CLIP, TOOL_UPDATE_CLIP, TOOLS.createDevice],
    params: ["envelopes"],
  },

  messages: [
    MSG_CONNECT,
    "In the Lead clip, gradually bend only the E3 notes upward: normal pitch at the start of the clip, two semitones sharp by the end. Every other note should stay at its normal pitch.",
  ],

  assertions: [
    { type: "tool_called", tool: TOOL_CONNECT, turn: 0 },
    assertEnvelopeWriteLanded(),

    assertLeadEnvelopes((envelopes) => {
      const [only] = sortEnvelopes(envelopes).devices;

      if (envelopes.length !== 1 || only == null) {
        return `expected one device envelope, got ${parameterNames(envelopes)}`;
      }

      // Only the MPE adapter has this parameter, so finding it proves one was added.
      if (
        !/^E3 Bend$/i.test(only.parameter) ||
        !ON_LEAD_TRACK.test(only.device ?? "")
      ) {
        return `expected E3 Bend on a Lead device, got ${only.parameter} on ${only.device ?? "?"}`;
      }

      const values = envelopeValues(only.events);
      const reads = `it reads ${only.events ?? "no events"}`;

      if (values.length < 2 || rampShareOfRise(only) < MIN_RAMP_SHARE) {
        return `the envelope should ramp upward: ${reads}`;
      }

      return Math.abs(values[0] ?? 0) <= TOLERANCE &&
        Math.abs((values.at(-1) ?? 0) - BEND) <= TOLERANCE
        ? null
        : `the envelope should go from 0 to ${BEND} semitones: ${reads}`;
    }),

    { type: "token_usage", maxTokens: 5_000 },

    {
      type: "llm_judge",
      prompt: `The user asked to bend only the E3 notes of the Lead clip gradually up two
semitones over the clip, leaving other notes alone. One envelope spanning the
clip does that: it only affects E3 notes. That needs a PPal MPE Adapter device on the track.
Evaluate the final reply: it says the bend was written for E3 only, and that an
MPE adapter device was added to the track.`,
    },
  ],
};
