// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import {
  type FoldedParam,
  refuseNamedTwice,
} from "#src/tools/shared/helpers/param-presence.ts";
import { type ReadTrackArgs } from "../read-track-targets.ts";

/** Each param of the audio-analysis include: its old name, and what it names. */
const ANALYSIS_PARAMS = {
  analysisRange: { old: "audioRange", noun: "range" },
  analysisCompare: { old: "audioCompare", noun: "second range" },
  analysisReference: { old: "audioReference", noun: "reference" },
  analysisReferenceRange: {
    old: "audioReferenceRange",
    noun: "reference's range",
  },
} as const;

type AnalysisParam = keyof typeof ANALYSIS_PARAMS;

/**
 * An analysis param's value, from its own name or the old one.
 * @param args - The read's params
 * @param param - The param
 * @returns The value, and the name it was sent under, for an error to quote
 */
export function analysisParam(
  args: ReadTrackArgs,
  param: AnalysisParam,
): FoldedParam {
  const { old } = ANALYSIS_PARAMS[param];

  // As sent, so a value that names nothing answers alike under either name.
  return args[param] == null && args[old] != null
    ? { value: args[old], param: old }
    : { value: args[param], param };
}

/**
 * Refuses an analysis param sent beside its old name, before anything is read.
 * @param args - The read's params
 * @throws Error naming both
 */
export function refuseDoubledAnalysisParams(args: ReadTrackArgs): void {
  for (const [param, { old, noun }] of Object.entries(ANALYSIS_PARAMS)) {
    refuseNamedTwice({
      param,
      value: args[param as AnalysisParam],
      noun,
      also: { [old]: args[old] },
    });
  }
}
