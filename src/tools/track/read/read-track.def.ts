// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { z } from "zod";
import { addressingAliases } from "#src/tools/shared/schema/addressing-params.ts";
import { defineTool } from "#src/tools/shared/tool-framework/define-tool.ts";
import { deprecatedParam } from "#src/tools/shared/tool-framework/hidden-param.ts";
import { param } from "#src/tools/shared/tool-framework/modal-config.ts";
import { trackPathFromIndex } from "#src/tools/shared/validation/helpers/path-from-index.ts";

export const toolDefReadTrack = defineTool("ppal-read-track", {
  title: "Read Track",
  description:
    "Read track settings, clips, and devices by id or path. Returns overview by default. Use include to add detail.",

  annotations: {
    readOnlyHint: true,
    destructiveHint: false,
  },

  inputSchema: {
    id: z.coerce
      .string()
      .optional()
      .describe("track or take lane id(s), comma-separated"),

    ...addressingAliases({ idAlias: "trackId" }),
    path: z.coerce
      .string()
      .optional()
      .describe(
        "track path(s) to read, comma-separated: 't<index>' (t0 is the first track, so a user's \"track 3\" is t2), 'rt0' for a return, 'mt' for the main track, 't0/l0' for one take lane",
      ),

    trackType: deprecatedParam(
      z.enum(["regular", "return", "master"]).optional(),
      { replacedBy: "path", example: trackPathFromIndex },
    ),
    trackIndex: deprecatedParam(z.coerce.number().int().min(0).optional(), {
      replacedBy: "path",
      example: trackPathFromIndex,
    }),
    include: param(
      z
        .array(
          z.enum([
            "session-clips",
            "arrangement-clips",
            "notes",
            "timing",
            "sample",
            "warp",
            "devices",
            "drum-map",
            "routings",
            "available-routings",
            "mixer",
            "color",
            "audio",
            "*",
          ]),
        )
        .default([]),
      {
        default: includeDescription(
          "; to hear a clip's source audio, use ppal-read-clip with include sample-audio",
        ),
        sampleAudioOff: includeDescription(""),
        // `routings` joins `available-routings`: small mode hides all four
        // routing write params, so it could see the state, not the choices, and
        // change neither. `warp` is dropped to match read-clip.
        smallModel: {
          description:
            "session-clips, arrangement-clips = clip lists (arrangement-clips also lists take lanes). notes, timing, sample = clip detail (use with clips). devices, mixer = track data. drum-map = the kit's actual pad pitches and names, plus drumRackPath (a pad path is <drumRackPath>/p<note>); read it before writing drums. color = track + clip color",
          excludeEnumValues: [
            "routings",
            "available-routings",
            "warp",
            "audio",
            "*",
          ],
        },
      },
    ),
    audioRange: param(z.coerce.string().optional(), {
      default:
        'with include audio: bars to measure, "1-8" or "5", or a Session clip slot "s2" (its latest run of bars). Default: every measured bar',
      smallModel: null,
    }),
    audioCompare: param(z.coerce.string().optional(), {
      default:
        "with include audio: a second bar range or clip slot; adds its differences from audioRange",
      smallModel: null,
    }),
    audioReference: param(z.coerce.string().optional(), {
      default:
        "with include audio: path of a reference track with a listener; compares this track to it and names the tracks behind each band that differs. For a song file: load it onto a muted audio track and read mt against it",
      smallModel: null,
    }),
    audioReferenceRange: param(z.coerce.string().optional(), {
      default:
        "with audioReference: the reference's bars (default: audioRange)",
      smallModel: null,
    }),
  },
});

/**
 * @param sampleAudio - Where to hear a clip, or "" when sample-audio isn't offered
 * @returns The `include` description for a large model
 */
function includeDescription(sampleAudio: string): string {
  return `session-clips, arrangement-clips = clip lists (arrangement-clips also lists take lanes). notes, timing, sample, warp = clip detail (use with clips). devices, routings, available-routings, mixer = track data. drum-map = the kit's actual pad pitches and names, plus drumRackPath (a pad path is <drumRackPath>/p<note>); read it before writing drums. color = track + clip color. audio = measurements from the track's PPal Listener device (not part of *)${sampleAudio}. "*" = all`;
}
