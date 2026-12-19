// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { parseToolResult } from "#evals/chat/mcp.ts";
import { type ToolCall } from "#evals/chat/shared/types.ts";
import { TOOLS } from "#evals/shared/tool-names.ts";
import { getAllToolCalls } from "../../../assertions/index.ts";
import { type EvalTurnResult } from "../../../types.ts";
import { argText } from "./listener-checks.ts";

/**
 * The track the model put the reference song on, from its clip path.
 *
 * @param turns - The run's turns
 * @returns The track path (e.g. "t5"), or undefined
 */
export function referenceTrack(turns: EvalTurnResult[]): string | undefined {
  const clip = getAllToolCalls(turns, "any").find(
    (c) =>
      c.name === TOOLS.createClip &&
      c.isError !== true &&
      argText(c.args.sampleFile).endsWith("reference-song.wav"),
  );

  return argText(clip?.args.path).match(/^t\d+/)?.[0];
}

/**
 * Whether the track holding the reference song was muted: created muted, or
 * muted after. A mute on some other track doesn't count.
 *
 * @param turns - The run's turns
 * @returns True when the reference track was muted
 */
export function mutedReference(turns: EvalTurnResult[]): boolean {
  const track = referenceTrack(turns);

  if (track == null) {
    return false;
  }

  return getAllToolCalls(turns, "any").some(
    (c) =>
      c.isError !== true &&
      c.args.mute === true &&
      (c.name === TOOLS.createTrack
        ? resultPaths(c).includes(track)
        : c.name === TOOLS.updateTrack &&
          // A call by `id` names the path only in its result.
          [
            ...argText(c.args.path)
              .split(",")
              .map((path) => path.trim()),
            ...resultPaths(c),
          ].includes(track)),
  );
}

// The tracks a call's result names: one result entry, or a list.
function resultPaths(call: ToolCall): string[] {
  if (call.result == null) {
    return [];
  }

  try {
    const parsed: unknown = parseToolResult(call.result);

    return (Array.isArray(parsed) ? parsed : [parsed]).flatMap((entry) => {
      const path = (entry as { path?: unknown } | null)?.path;

      return typeof path === "string" ? [path] : [];
    });
  } catch {
    return [];
  }
}
