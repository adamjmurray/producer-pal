// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { type EvalTurnResult } from "../../../types.ts";
import { getToolCalls } from "../../../assertions/index.ts";
import { argText } from "../../arg-text.ts";
import { TOOL_READ_CLIP } from "../helpers/clip-tool-constants.ts";

/**
 * Whether a clip read that worked asked for the audio.
 *
 * @param turns - The run's turns
 * @returns True when one did
 */
export function askedForSampleAudio(turns: EvalTurnResult[]): boolean {
  return getToolCalls(turns).some(
    (call) =>
      call.name === TOOL_READ_CLIP &&
      argText(call.args.include).includes("sample-audio"),
  );
}

/**
 * Whether a clip read got audio back. A read that attaches nothing still
 * succeeds, so asking for the audio doesn't show this.
 *
 * @param turns - The run's turns
 * @returns True when one did
 */
export function gotSampleAudio(turns: EvalTurnResult[]): boolean {
  return getToolCalls(turns).some(
    (call) =>
      call.name === TOOL_READ_CLIP &&
      /sampleAudio"?:\s*"attached/.test(call.result ?? ""),
  );
}
