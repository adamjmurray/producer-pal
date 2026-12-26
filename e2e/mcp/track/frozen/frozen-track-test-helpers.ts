// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

/**
 * What the frozen-track e2e suites share: tracks-test's tracks, the reason a
 * write to a frozen one is refused, and what its frozen tracks hold.
 */
import { beforeEach, expect } from "vitest";
import {
  getToolErrorMessage,
  isToolError,
  type McpTestContext,
  parseToolResult,
  readIdAtPath,
} from "../../mcp-test-helpers.ts";

export const SOURCE_MIDI = 0;
export const SOURCE_AUDIO = 1;
export const FROZEN_MIDI = 2;
export const FROZEN_AUDIO = 3;

/** Each frozen track's arrangement clips as the Set has them, by track index. */
const FROZEN_ARRANGEMENT: Record<number, ArrangedClip[]> = {
  [FROZEN_MIDI]: [
    { path: "t2[1|1]", arrangementLength: "1bar" },
    { path: "t2[2|1]", arrangementLength: "1bar" },
  ],
  [FROZEN_AUDIO]: [{ path: "t3[1|1]", arrangementLength: "1bar" }],
};

export interface Entry {
  id?: string;
  path?: string;
  ok?: false;
  detail?: string;
}

interface ArrangedClip {
  path?: string;
  arrangementLength?: string;
}

interface TrackClips {
  sessionClips?: Entry[];
  arrangementClips?: ArrangedClip[];
}

export interface FrozenTrackCalls {
  /** Call a tool, returning its raw result. */
  call: (name: string, args: Record<string, unknown>) => Promise<unknown>;
  /** Why a write to each frozen track is refused, by track index. */
  frozenReason: Record<number, string>;
  /** Where a track's arrangement clips sit and how long they are. */
  readArrangement: (index: number) => Promise<ArrangedClip[]>;
  /** Assert a frozen track's clips are the ones the Set has. */
  expectFrozenUntouched: (index: number) => Promise<void>;
}

/**
 * The frozen-track calls, bound to a test context. Reads the frozen tracks' ids
 * before each test, so call it after setupMcpTestContext().
 * @param ctx - The MCP test context the suite set up
 * @returns The calls
 */
export function frozenTrackCalls(ctx: McpTestContext): FrozenTrackCalls {
  const frozenReason: Record<number, string> = {};

  beforeEach(async () => {
    for (const index of [FROZEN_MIDI, FROZEN_AUDIO]) {
      const id = await readIdAtPath(
        ctx.client!,
        "ppal-read-track",
        `t${index}`,
      );

      frozenReason[index] =
        `track t${index} (id ${id}) is frozen; ask the user to unfreeze it`;
    }
  });

  const call = async (
    name: string,
    args: Record<string, unknown>,
  ): Promise<unknown> => await ctx.client!.callTool({ name, arguments: args });

  const readTrackClips = async (index: number): Promise<TrackClips> =>
    parseToolResult<TrackClips>(
      await call("ppal-read-track", {
        path: `t${index}`,
        include: ["session-clips", "arrangement-clips", "timing"],
      }),
    );

  const readArrangement = async (index: number): Promise<ArrangedClip[]> =>
    arranged(await readTrackClips(index));

  const expectFrozenUntouched = async (index: number): Promise<void> => {
    const clips = await readTrackClips(index);

    expect(clips.sessionClips?.map((clip) => clip.path)).toStrictEqual([
      `t${index}/s0`,
    ]);
    expect(arranged(clips)).toStrictEqual(FROZEN_ARRANGEMENT[index]);
  };

  return { call, frozenReason, readArrangement, expectFrozenUntouched };
}

/**
 * Assert a call with one target was refused.
 * @param result - The raw tool result
 * @param reason - The expected reason
 */
export function expectRefused(result: unknown, reason: string): void {
  expect(isToolError(result)).toBe(true);
  expect(getToolErrorMessage(result)).toBe(`Error: ${reason}`);
}

/**
 * @param clips - A track's clips
 * @returns Its arrangement clips' positions and lengths
 */
function arranged(clips: TrackClips): ArrangedClip[] {
  return (clips.arrangementClips ?? []).map(({ path, arrangementLength }) => ({
    path,
    arrangementLength,
  }));
}
