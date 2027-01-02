// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { z } from "zod";
import { SAMPLE_AUDIO_LIMIT_MB } from "#src/shared/max/contracts/sample-audio-contract.ts";
import {
  addressingAliases,
  clipSlotAliases,
} from "#src/tools/shared/schema/addressing-params.ts";
import { defineTool } from "#src/tools/shared/tool-framework/define-tool.ts";
import { param } from "#src/tools/shared/tool-framework/modal-config.ts";

/** Offered only while the sample audio setting is on. */
const SAMPLE_AUDIO = "sample-audio";

export const toolDefReadClip = defineTool("ppal-read-clip", {
  title: "Read Clip",
  description: {
    default: toolDescription(
      ` To hear an audio clip, use include ${SAMPLE_AUDIO}.`,
    ),
    sampleAudioOff: toolDescription(""),
  },
  annotations: {
    readOnlyHint: true,
    destructiveHint: false,
  },
  inputSchema: {
    id: z.coerce.string().optional().describe("clip id(s), comma-separated"),

    ...addressingAliases({ idAlias: "clipId" }),
    path: z.coerce
      .string()
      .optional()
      .describe(
        "clip location(s) to read, comma-separated, 0-based: a clip slot 't<track>/s<scene>' (e.g., 't0/s3'; 'rt<return>/s<scene>' on a Live 13 return track), or an arrangement clip covering a position, 't<track>[<position>]' (e.g., 't0[5|1]')",
      ),

    ...clipSlotAliases("t0/s3"),
    include: param(
      z
        .array(
          z.enum([
            "sample",
            "notes",
            "color",
            "timing",
            "warp",
            "envelopes",
            SAMPLE_AUDIO,
            "*",
          ]),
        )
        .default([]),
      {
        default: includeDescription(
          ` sample-audio = attaches the clip's whole source file, not how the clip sounds (no warp, pitch, gain, effects or cropping), ${SAMPLE_AUDIO_LIMIT_MB} MB per call; "*" leaves it out.`,
        ),
        sampleAudioOff: {
          description: includeDescription(""),
          excludeEnumValues: [SAMPLE_AUDIO],
        },
        smallModel: {
          description:
            "notes = MIDI data (muted notes hidden, counted in mutedNotes; only notes inside `plays` sound, when shown). timing = loop/start/end markers. sample = audio file info. color",
          excludeEnumValues: ["warp", "envelopes", SAMPLE_AUDIO, "*"],
        },
      },
    ),
  },
});

/**
 * @param sampleAudio - The sentence on sample-audio, or "" when it isn't offered
 * @returns The tool's own description
 */
function toolDescription(sampleAudio: string): string {
  return `Read clip settings, MIDI notes, audio properties, and automation.${sampleAudio} Returns overview by default. Use include to add detail. An arrangement clip reports its path as where it starts - 't0[5|1]', or 't0/l0[5|1]' on a take lane; read one by id or by any path covering it. A MIDI clip shows \`scale\` only when it differs from the Live Set's ("" = off).`;
}

/**
 * @param sampleAudio - The sentence on sample-audio, or "" when it isn't offered
 * @returns The `include` description for a large model
 */
function includeDescription(sampleAudio: string): string {
  return `notes = MIDI data (muted notes are hidden and counted in mutedNotes; edits leave them alone. A trimmed or split clip keeps its silent notes: unplayedNotes counts them and plays is the span that sounds). timing = loop/start/end markers. sample = audio file info (sampleFile, gainDb, pitchShift). warp = warp settings (sampleLength, sampleRate, warping, warpMode). color. envelopes = clip automation, session clips only (shown as envs: true when a clip has any); needs the Producer Pal remote script and a round trip per parameter, so ask for it by name - "*" leaves it out.${sampleAudio} "*" = all the rest`;
}
