// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { z } from "zod";
import { addressingAliases } from "#src/tools/shared/schema/addressing-params.ts";
import { defineTool } from "#src/tools/shared/tool-framework/define-tool.ts";
import { deprecatedParam } from "#src/tools/shared/tool-framework/hidden-param.ts";
import { param } from "#src/tools/shared/tool-framework/modal-config.ts";
import { trackPathFromIndex } from "#src/tools/shared/validation/helpers/path-from-index.ts";

// The listener is a work-in-progress: debug builds opt in with ENABLE_LISTENER.
const LISTENER = process.env.ENABLE_LISTENER === "true";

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
            ...(LISTENER ? (["audio"] as const) : []),
            "*",
          ]),
        )
        .default([]),
      {
        default: `session-clips, arrangement-clips = clip lists (arrangement-clips also lists take lanes). notes, timing, sample, warp = clip detail (use with clips). devices, routings, available-routings, mixer = track data. drum-map = the kit's actual pad pitches and names, plus drumRackPath (a pad path is <drumRackPath>/p<note>); read it before writing drums. color = track + clip color.${LISTENER ? " audio = measurements from the track's PPal Listener device (not part of *)." : ""} "*" = all`,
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
    ...(LISTENER
      ? {
          audioRange: param(z.coerce.string().optional(), {
            default:
              'with include audio: bars to measure, "1-8" or "5" (default: every measured bar)',
            smallModel: null,
          }),
          audioCompare: param(z.coerce.string().optional(), {
            default:
              "with include audio: a second bar range; adds its differences from audioRange",
            smallModel: null,
          }),
          audioReference: param(z.coerce.string().optional(), {
            default:
              "with include audio: path of a reference track with a listener (e.g. a muted track holding a reference song); compares this track to it and names the tracks behind each band that differs",
            smallModel: null,
          }),
          audioReferenceRange: param(z.coerce.string().optional(), {
            default:
              "with audioReference: the reference's bars (default: audioRange)",
            smallModel: null,
          }),
        }
      : {}),
  },
});
