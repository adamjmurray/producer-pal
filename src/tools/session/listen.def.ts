// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { z } from "zod";
import { defineTool } from "#src/tools/shared/tool-framework/define-tool.ts";
import { addressingAliases } from "#src/tools/shared/schema/addressing-params.ts";

const tap = z.enum(["pre-fx", "post-fx", "post-mixer", "main"]).optional();
const side = z
  .object({
    captureId: z.coerce.string().optional(),
    path: z.coerce.string().optional(),
    id: z.coerce.string().optional(),
    tap,
  })
  .strict()
  .optional();

export const toolDefListen = defineTool("ppal-listen", {
  title: "Listen",
  description:
    "Hear processed Arrangement audio through PPal Capture on Main. Plays aloud from stopped transport. Repeat with sessionId alone. Cached audio needs no playback.",
  annotations: { readOnlyHint: false, destructiveHint: false },
  omitInSmallModel: true,
  inputSchema: {
    action: z
      .enum([
        "listen",
        "status",
        "compare",
        "retrieve",
        "list",
        "pin",
        "delete",
        "end-session",
      ])
      .optional()
      .describe(
        "Default listen. One pass for a comma-separated list. Compare returns A then B at original levels.",
      ),
    sessionId: z.coerce
      .string()
      .optional()
      .describe(
        "From the first take. Required to reuse routes and access that session's captures.",
      ),

    path: z.coerce
      .string()
      .optional()
      .describe("Up to three tracks or returns plus Main, e.g. t1,t2,rt0,mt"),
    id: z.coerce
      .string()
      .optional()
      .describe("Track id or comma-separated list"),
    ...addressingAliases(),
    tap: tap.describe("Default post-fx. Main is heard at the device."),
    start: z
      .string()
      .optional()
      .describe(
        "bar|beat, e.g. 5|1. For retrieve, seconds into the take, e.g. 0.5s.",
      ),
    length: z
      .string()
      .optional()
      .describe("e.g. 2bar or 3beat. For retrieve, seconds, e.g. 1s."),
    preroll: z
      .string()
      .optional()
      .describe("Default 1bar. Whole bars, beats or seconds."),
    tail: z
      .string()
      .optional()
      .describe("Decay after the range, e.g. 0.5s. Default 0s."),

    calibration: z
      .object({
        setId: z.coerce.string(),
        sampleRate: z.coerce.number().int().positive(),
        offsetFrames: z.coerce.number().int(),
      })
      .strict()
      .optional()
      .describe(
        "Measured common delay for this take only. Recheck after routing or latency changes.",
      ),

    quality: z
      .enum(["standard", "high", "original"])
      .optional()
      .describe("24 or 48 kHz PCM16, or native float WAV"),
    output: z.enum(["audio", "metadata"]).optional(),
    captureId: z.coerce
      .string()
      .optional()
      .describe("For retrieve, pin or delete"),
    label: z.string().max(120).optional(),
    pin: z
      .boolean()
      .optional()
      .describe(
        "Keep this take until unpinned, deleted or the server restarts",
      ),
    restore: z
      .boolean()
      .optional()
      .describe("Release the route immediately after listening"),
    a: side.describe("First comparison side. One captureId, path or id."),
    b: side.describe("Second comparison side. One captureId, path or id."),
  },
});
