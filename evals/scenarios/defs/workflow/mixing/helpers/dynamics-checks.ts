// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { TOOLS } from "#evals/shared/tool-names.ts";
import { getToolCalls } from "../../../../assertions/index.ts";
import { type EvalTurnResult } from "../../../../types.ts";
import { argText, readsAudioOf } from "../listener-checks.ts";

// Stock devices that limit, compress or clip.
const DYNAMICS =
  /limiter|compressor|dynamics|clip|saturator|drum buss|roar|overdrive|dynamic tube|pedal|transient/i;

// "bars 1-8 (14.6 s", or "bars 1-8 (measured 1-2, 5, 5.5 s" when bars are missing.
const READING = /\bbars? ([\d-]+) \((?:measured ((?:\d+(?:-\d+)?, )+))?/g;

/**
 * Whether the model read a track's audio over enough bars at once.
 * @param turns - The run's turns
 * @param track - The track's path
 * @param bars - The fewest measured bars that count
 * @returns True when one reading covers them
 */
export function readsBarsOf(
  turns: EvalTurnResult[],
  track: string,
  bars: number,
): boolean {
  return getToolCalls(turns, "any")
    .filter((c) => readsAudioOf(c, track))
    .flatMap((c) => [...(c.result ?? "").matchAll(READING)])
    .some(([, span = "", measured]) => countBars(measured ?? span) >= bars);
}

/**
 * Whether the model put a device that can tame peaks on a track.
 * @param turns - The run's turns
 * @param track - The track's path
 * @returns True when it added one there
 */
export function addsDynamicsTo(
  turns: EvalTurnResult[],
  track: string,
): boolean {
  return getToolCalls(turns, "any")
    .filter((c) => c.name === TOOLS.createDevice)
    .some((c) => {
      const names = [c.args.deviceName, c.args.device, c.args.preset]
        .map(argText)
        .find((text) => text !== "")
        ?.split(",");

      return argText(c.args.path)
        .split(",")
        .some(
          (path, i) =>
            path.trim().startsWith(`${track}/`) &&
            DYNAMICS.test(names?.[i] ?? names?.[0] ?? ""),
        );
    });
}

// "1-2, 5" is three bars.
function countBars(spans: string): number {
  return spans
    .split(",")
    .filter((span) => span.trim() !== "")
    .reduce((sum, span) => {
      const [from = 0, to = from] = span.split("-").map(Number);

      return sum + to - from + 1;
    }, 0);
}
