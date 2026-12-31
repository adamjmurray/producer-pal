// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

// What one update-clip call keeps between its targets. A target's write can't
// reach into another's, so what one clip's update has to say to the next (a
// move that didn't free its span, a span written over) rides here. It is built
// per call and dies with it: never hold a LiveAPI past the request.

import {
  type ConvertProgress,
  newConvertProgress,
} from "#src/tools/clip/convert/apply-clip-convert.ts";
import { type SplitRun } from "#src/tools/shared/arrangement/arrangement-splitting.ts";
import { type SplitClipSpan } from "#src/tools/shared/arrangement/splitting/arrangement-splitting-warnings.ts";
import {
  type LandingLog,
  newLandingLog,
} from "#src/tools/shared/clip/landings/landing-log.ts";
import {
  type CallScale,
  newCallScale,
} from "#src/tools/shared/schema/scale/call-scale.ts";
import { type ClipReasons, newClipReasons } from "../entries/clip-reasons.ts";

/** One call's shared state. */
export interface ClipRun {
  context: Partial<ToolContext>;
  /** What each clip has to say beyond its own result */
  reasons: ClipReasons;
  /** The spans the call has written to the arrangement */
  landings: LandingLog;
  /** Destination tracks resolved so far, keyed by track index */
  destinationTracks: Map<number, LiveAPI>;
  /** Targets that were to free their span and didn't */
  stayed: Set<number>;
  /** Targets whose move and resize the call gave up on */
  calledOff: Set<number>;
  /** What the call asked Live about scales, each asked the first time it's needed */
  scale: CallScale;
  /** The call's cuts, once its first split clip is reached */
  split?: SplitRun;
  /**
   * Clips refused before anything is written to them, and why, by clip id: a
   * meter that can't read the note edits
   */
  refused: Map<string, string>;
  /** How many clips the call set out to cut */
  splitCount: number;
  /** Where the arrangement clips it can't cut sit */
  uncuttable: SplitClipSpan[];
  /** What the call's conversions know of each other */
  convert: ConvertProgress;
}

/**
 * The state for one call.
 * @param context - The request's context
 * @returns An empty run
 */
export function newClipRun(context: Partial<ToolContext>): ClipRun {
  return {
    context,
    reasons: newClipReasons(),
    landings: newLandingLog(),
    scale: newCallScale(),
    destinationTracks: new Map(),
    stayed: new Set(),
    calledOff: new Set(),
    refused: new Map(),
    splitCount: 0,
    uncuttable: [],
    convert: newConvertProgress(),
  };
}
