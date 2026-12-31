// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

/**
 * E2E tests for ppal-update-clip on the arrangement clips of a frozen track. A
 * move, a split, and a MIDI length that grows over another clip are refused.
 * Notes and other MIDI lengths land.
 * Uses: tracks-test (t1 "Source Audio" holds a clip at 1|1; t2 "Frozen MIDI"
 * holds 1-bar clips at 1|1 and 2|1; t3 "Frozen Audio" holds one at 1|1)
 * See: e2e/live-sets/specs/tracks-test-spec.md
 *
 * Run with: npm run e2e:mcp -- track/frozen/frozen-track-arrangement
 */
import { describe, expect, it } from "vitest";
import {
  getToolWarnings,
  parseToolResult,
  parseToolResultWithWarnings,
  setupMcpTestContext,
} from "../../mcp-test-helpers";
import { TRACKS_TEST_PATH } from "../../e2e-test-set.ts";
import {
  type Entry,
  expectRefused,
  FROZEN_AUDIO,
  FROZEN_MIDI,
  frozenTrackCalls,
  SOURCE_AUDIO,
} from "./frozen-track-test-helpers.ts";

// Opens the Set before each test, so a write that lands can't reach the next.
const ctx = setupMcpTestContext({ liveSetPath: TRACKS_TEST_PATH });

const { call, frozenReason, readArrangement, expectFrozenUntouched } =
  frozenTrackCalls(ctx);

const FIRST_MIDI = `t${FROZEN_MIDI}[1|1]`;
const SECOND_MIDI = `t${FROZEN_MIDI}[2|1]`;

describe("arrangement edits a frozen track refuses", () => {
  it("refuses to split a MIDI or audio clip, and leaves no copy behind", async () => {
    for (const index of [FROZEN_MIDI, FROZEN_AUDIO]) {
      expectRefused(
        await call("ppal-update-clip", {
          path: `t${index}[1|1]`,
          arrangementSplit: "1|3",
        }),
        `arrangementSplit ignored: ${frozenReason[index]}`,
      );
      await expectFrozenUntouched(index);
    }
  });

  it("refuses to grow a MIDI clip over the next one", async () => {
    expectRefused(
      await call("ppal-update-clip", {
        path: FIRST_MIDI,
        arrangementLength: "1bar+n/2",
      }),
      `arrangementLength ignored: ${frozenReason[FROZEN_MIDI]}`,
    );
    await expectFrozenUntouched(FROZEN_MIDI);
  });

  it("refuses to move a clip along its own track", async () => {
    expectRefused(
      await call("ppal-update-clip", {
        path: SECOND_MIDI,
        toPath: `t${FROZEN_MIDI}[9|1]`,
      }),
      `not moved: ${frozenReason[FROZEN_MIDI]}`,
    );
    await expectFrozenUntouched(FROZEN_MIDI);
  });

  it("splits the other track's clip, with no warning about the frozen one's position", async () => {
    const result = await call("ppal-update-clip", {
      path: `t${SOURCE_AUDIO}[1|1],${SECOND_MIDI}`,
      arrangementSplit: "1|2,2|3",
    });

    // 2|3 cut nothing, but the refused clip spans it and says why.
    expect(getToolWarnings(result)).toStrictEqual([]);

    const { data } = parseToolResultWithWarnings<Entry[]>(result);

    expect(data).toHaveLength(3);
    expect(data.slice(0, 2).map(({ path }) => path)).toStrictEqual([
      `t${SOURCE_AUDIO}[1|1]`,
      `t${SOURCE_AUDIO}[1|2]`,
    ]);
    expect(data[2]).toStrictEqual(
      expect.objectContaining({
        ok: false,
        detail: `arrangementSplit ignored: ${frozenReason[FROZEN_MIDI]}`,
      }),
    );
    expect(
      (await readArrangement(SOURCE_AUDIO)).map(({ path }) => path),
    ).toStrictEqual([`t${SOURCE_AUDIO}[1|1]`, `t${SOURCE_AUDIO}[1|2]`]);
    await expectFrozenUntouched(FROZEN_MIDI);
  });
});

describe("arrangement edits that land on a frozen track", () => {
  it("grows a MIDI clip into empty space, and shortens it", async () => {
    for (const arrangementLength of ["2bar", "n/2"]) {
      const entry = parseToolResult<Entry>(
        await call("ppal-update-clip", {
          path: SECOND_MIDI,
          arrangementLength,
        }),
      );

      expect(entry.path).toBe(SECOND_MIDI);
      expect(entry.detail).toBeUndefined();
      expect(await readArrangement(FROZEN_MIDI)).toStrictEqual([
        { path: FIRST_MIDI, arrangementLength: "1bar" },
        { path: SECOND_MIDI, arrangementLength },
      ]);
    }
  });

  it("writes a MIDI clip's notes, and says they aren't heard", async () => {
    const readNotes = async (): Promise<string> =>
      parseToolResult<{ notes: string }>(
        await call("ppal-read-clip", { path: SECOND_MIDI, include: ["notes"] }),
      ).notes;

    // A pitch the Set's clip doesn't have, so finding it proves the write.
    expect(await readNotes()).not.toContain("G8");

    const entry = parseToolResult<Entry>(
      await call("ppal-update-clip", { path: SECOND_MIDI, notes: "G8 1|2" }),
    );

    expect(entry).toStrictEqual(
      expect.objectContaining({
        path: SECOND_MIDI,
        detail: `track t${FROZEN_MIDI} is frozen: not heard until the user unfreezes it`,
      }),
    );
    expect(await readNotes()).toContain("G8");
  });
});
