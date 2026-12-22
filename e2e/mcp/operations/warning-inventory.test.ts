// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

/**
 * E2E inventory of the `WARNING:` blocks the tools still raise, and of the
 * calls that raise none. Anything about one target belongs on that target's own
 * entry, so this suite pins down what is left: a per-target warning
 * slipping back in fails here instead of going unnoticed.
 *
 * Each probe asserts the exact warnings, in order — not "contains", and not
 * "at least". Ids are read out of the Set, since Live reassigns them on open.
 *
 * Uses: e2e-test-set. See: e2e/live-sets/specs/e2e-test-set-spec.md
 *
 * Run with: npm run e2e:mcp -- operations/warning-inventory
 */
import { describe, expect, it } from "vitest";
import {
  type CreateClipResult,
  getToolErrorMessage,
  getToolWarnings,
  isToolError,
  parseToolResult,
  parseToolResultWithWarnings,
  readIdAtPath,
  setupMcpTestContext,
  sleep,
} from "../mcp-test-helpers";
import { EMPTY_MIDI_TRACK } from "../e2e-test-set.ts";

const ctx = setupMcpTestContext();

/** t8, the empty MIDI track the arrangement probes build their clips on. */
const SCRATCH = `t${EMPTY_MIDI_TRACK}`;

/** A colour Live's palette does not hold, so every write of it snaps. */
const OFF_PALETTE = "#123456";

/** One send of a write result: only what these probes read off it. */
interface SendEntry {
  return?: string;
  ok?: false;
  detail?: string;
}

/** One entry of a multi-target write result. */
interface TargetEntry {
  id?: string;
  color?: string;
  path?: string;
  ok?: false;
  /** Clips only: true when another clip in the call was moved on top of it. */
  deleted?: boolean;
  detail?: string;
  sends?: SendEntry[];
}

describe("warnings the tools still raise", () => {
  it("refuses count on the types that copy once, copying nothing", async () => {
    for (const [type, path] of [
      ["device", "t2/d2"],
      ["chain", "t6/d0/c0"],
      ["drum-pad", "t0/d0/pC1"],
    ] as const) {
      expect(
        await errorFrom("ppal-duplicate", {
          type,
          path,
          ...(type === "drum-pad" ? { toPath: "t0/d0/pC2" } : {}),
          count: 2,
        }),
      ).toBe(
        `Error: count is only for type "track" or "scene"; this call has type "${type}". Change the type or drop count.`,
      );
    }
  });

  it("refuses what a track's take-lane copy has no use for, copying nothing", async () => {
    parseToolResult<CreateClipResult>(
      await ctx.client!.callTool({
        name: "ppal-create-clip",
        arguments: { path: `${SCRATCH}[1|1]`, notes: "C3 1|1" },
      }),
    );
    await sleep(100);

    const laneCopy = {
      type: "track",
      path: SCRATCH,
      toPath: "t10/l0",
    };

    expect(await errorFrom("ppal-duplicate", { ...laneCopy, count: 2 })).toBe(
      'Error: count is only for destination "new track"; this call has destination "lane". Change the destination or drop count.',
    );

    expect(
      await errorFrom("ppal-duplicate", {
        ...laneCopy,
        toPath: "t10/l1",
        withoutClips: true,
        withoutDevices: true,
      }),
    ).toBe(
      'Error: withoutClips, withoutDevices are only for destination "new track"; this call has destination "lane". Change the destination or drop withoutClips, withoutDevices.',
    );

    expect(
      await errorFrom("ppal-duplicate", {
        ...laneCopy,
        toPath: "t10/l2",
        routeToSource: true,
      }),
    ).toBe(
      'Error: routeToSource is only for destination "new track"; this call has destination "lane". Change the destination or drop routeToSource.',
    );

    expect(
      await errorFrom("ppal-duplicate", {
        ...laneCopy,
        toPath: "t10/l0,t10/l1",
        count: 2,
      }),
    ).toBe(
      'Error: count repeats one path, but toPath names 2. Drop count and let toPath name each take lane (e.g. toPath: "t2/l0,t2/l1").',
    );
  });

  // A retired index says nothing about how to spell the path that replaces it,
  // so the warning has to name the path this very call should have sent.
  it("names the path a deprecated trackIndex meant", async () => {
    expect(
      await warningsFrom("ppal-read-track", { trackIndex: 0 }),
    ).toStrictEqual([
      'WARNING: param "trackIndex" is deprecated and will be removed; use "path" instead (e.g. path: "t0")',
    ]);
  });

  it("names an argument it did not recognise, and a blank destination", async () => {
    expect(
      await warningsFrom("ppal-read-track", { path: "t0", bogusArg: 1 }),
    ).toStrictEqual(["WARNING: ignored unexpected argument(s): bogusArg"]);

    expect(
      await warningsFrom("ppal-update-clip", {
        path: "t0/s0",
        name: "Blank Destination",
        toPath: "   ",
      }),
    ).toStrictEqual(["WARNING: blank toPath ignored: leave it out instead"]);
  });

  it("says once that a beat in notes is past the bar", async () => {
    expect(
      await warningsFrom("ppal-create-clip", {
        path: `${SCRATCH}/s0,${SCRATCH}/s1`,
        notes: "C3 1|9 D3 1|10",
      }),
    ).toStrictEqual([
      "WARNING: Beat 9 exceeds the bar (beatsPerBar=4); it will land in a later bar — did you mean a higher bar number?",
    ]);
  });
});

describe("calls that report on the entry and warn about nothing", () => {
  // This used to be a whole-call warning naming the lane and a count. The
  // clip that was left unwritten carries the news itself now.
  it("says the first of two moves onto one spot was overwritten, and warns nothing", async () => {
    for (const bar of ["1|1", "5|1"]) {
      parseToolResult<CreateClipResult>(
        await ctx.client!.callTool({
          name: "ppal-create-clip",
          arguments: {
            path: `${SCRATCH}[${bar}]`,
            notes: "C3 1|1",
            length: "1bar",
          },
        }),
      );
      await sleep(100);
    }

    const entries = await entriesFrom("ppal-update-clip", {
      path: `${SCRATCH}[1|1],${SCRATCH}[5|1]`,
      toPath: "[21|1],[21|1]",
    });

    expect(entries[0]).toStrictEqual(
      expect.objectContaining({
        detail: `overwritten later in this call by ${SCRATCH}[21|1]`,
      }),
    );
    expect(entries[1]?.path).toBe(`${SCRATCH}[21|1]`);
  });

  it("says on each entry that a colour snapped to the palette", async () => {
    const snapped = {
      color: "#3C3C3C",
      detail: expect.stringContaining(
        `color ${OFF_PALETTE} is not in Live's palette; landed as #3C3C3C`,
      ),
    };

    const tracks = await entriesFrom("ppal-update-track", {
      path: `${SCRATCH},t10`,
      color: OFF_PALETTE,
    });

    expect(tracks).toStrictEqual([
      expect.objectContaining(snapped),
      expect.objectContaining(snapped),
    ]);

    const scenes = await entriesFrom("ppal-update-scene", {
      path: "s3,s6",
      color: OFF_PALETTE,
    });

    expect(scenes).toStrictEqual([
      expect.objectContaining(snapped),
      expect.objectContaining(snapped),
    ]);

    const clip = await entryFrom("ppal-update-clip", {
      path: "t0/s0",
      color: OFF_PALETTE,
    });

    expect(clip).toStrictEqual(expect.objectContaining(snapped));
  });

  it("refuses a move, ignores a param, and misses a param name in silence", async () => {
    const refusedMove = await entryFrom("ppal-update-clip", {
      path: "t0/s0",
      toPath: "t5/s3",
      name: "Moved",
    });

    expect(refusedMove.detail).toBe(
      `not moved: track ${await label("ppal-read-track", "t5")} is audio; a MIDI clip needs a MIDI track`,
    );

    const ignoredParam = await entryFrom("ppal-update-clip", {
      path: "t0/s0",
      name: "P",
      warpMode: "beats",
    });

    expect(ignoredParam.detail).toBe("warpMode ignored: the clip is MIDI");

    // The param was all it asked, so a miss fails the call.
    const unknownParam = await errorFrom("ppal-update-device", {
      path: "t0/d0",
      params: [{ name: "Nope", value: 1 }],
    });

    expect(unknownParam).toContain(
      `no param landed — "Nope": not found on ${await label("ppal-read-device", "t0/d0")}`,
    );
  });

  it("refuses a param, a send and a device move on the target's own entry", async () => {
    // update-device's `params` list reports per param; gainDb and the other
    // chain-and-pad arguments have no entry of their own, so they ride on the
    // target's. The rack takes nothing else here, so its slot is a skip.
    const ignoredArg = await entriesFrom("ppal-update-device", {
      path: "t0/d0,t0/d0/pC1/c0",
      gainDb: -6,
    });

    expect(ignoredArg[0]).toStrictEqual({
      path: "t0/d0",
      ok: false,
      detail: "gainDb ignored: can't be set on a device",
    });
    // The chain it was sent alongside takes it, and keeps its own slot.
    expect(ignoredArg[1]?.path).toBe("t0/d0/pC1/c0");

    // A rack's return chains belong to the rack, so the pad the call named is
    // what has nothing matching. The send was all it asked, so the call fails.
    const padSend = await errorFrom("ppal-update-device", {
      path: "t0/d0/pC1",
      sends: [{ return: "Nope", gainDb: -10 }],
    });

    expect(padSend).toContain(
      'no send landed — "Nope": no return chain matching "Nope" (returns: a Saturator)',
    );

    const rackLabel = await label("ppal-read-device", "t0/d0");
    const refusedCopy = await entriesFrom("ppal-duplicate", {
      type: "device",
      path: `t11/d0,t0/d0`,
    });

    expect(refusedCopy[1]).toStrictEqual({
      path: "t0/d0",
      ok: false,
      detail:
        `the copy of ${rackLabel} could not be moved to "t0/d1": ` +
        "the destination already has an instrument, and only one is allowed",
    });
  });

  // The take-lanes arrow is taught in the tool descriptions, not on each entry.
  it("puts only the lane path on a take-lane clip's entry", async () => {
    const onLane = await entryFrom("ppal-create-clip", {
      path: `${SCRATCH}/l0[13|1]`,
      notes: "C3 1|1",
      length: "1bar",
    });

    expect(onLane.path).toBe(`${SCRATCH}/l0[13|1]`);
    expect(onLane.detail).toBeUndefined();

    const copied = await entryFrom("ppal-duplicate", {
      type: "clip",
      path: `${SCRATCH}/l0[13|1]`,
      toPath: `${SCRATCH}/l0[17|1]`,
    });

    expect(copied.detail).toBe("re-created on the take lane");
  });

  // openPluginWindow is about the one device the call selected, so its entry
  // carries the refusal rather than a warning.
  it("says on the selected device's entry that it is not a plug-in", async () => {
    const selected = parseToolResultWithWarnings<{
      selectedDevice?: TargetEntry;
    }>(
      await ctx.client!.callTool({
        name: "ppal-select",
        arguments: { path: "t3/d0", openPluginWindow: true },
      }),
    );

    expect(selected.warnings).toStrictEqual([]);
    expect(selected.data.selectedDevice?.detail).toBe(
      "openPluginWindow ignored: not a plug-in (VST/AU)",
    );
  });

  it("says on the moved clip's entry that it replaced the one there", async () => {
    const moved = await entryFrom("ppal-update-clip", {
      path: "t0/s0",
      toPath: "t1/s0",
    });

    expect(moved.detail).toBe("overwrote the existing clip at t1/s0");
  });

  it("rounds a send, refuses one a track can't take, and skips an empty pad", async () => {
    const send = await entryFrom("ppal-update-track", {
      path: "t0",
      sends: [{ return: "A", gainDb: -12.345 }],
    });

    expect(sendsOf(send)[0]?.detail).toBe(
      "gainDb read back as shown, not as sent",
    );

    // The main track has no sends at all, so the write has nowhere to land.
    // It was all the call asked, so the call fails instead of warning.
    const mainSend = await errorFrom("ppal-update-track", {
      path: "mt",
      sends: [{ return: "A", gainDb: -10 }],
    });

    expect(mainSend).toContain("no send landed");
    expect(mainSend).toContain("the track has no sends");

    // Which return tracks exist is a fact about the Set, so it is resolved once
    // — and every track the call named still says it on its own entry, as a
    // skip since the send was all it asked.
    const noReturn = await entriesFrom("ppal-update-track", {
      path: `t0,${SCRATCH}`,
      sends: [{ return: "Nope", gainDb: -10 }],
    });

    expect(noReturn).toStrictEqual(
      ["t0", SCRATCH].map((path) => ({
        path,
        ok: false,
        detail:
          'no send landed — "Nope": no return track matching "Nope" (Available: A-Delay, B-Reverb)',
      })),
    );

    const pads = await entriesFrom("ppal-update-device", {
      path: "t0/d0/pC1,t0/d0/pC2",
      mute: true,
    });

    expect(pads[1]!.path).toBe("t0/d0/pC2");
    expect(pads[1]!.detail).toContain("has no chains");

    const nothingThere = await entryFrom("ppal-delete", {
      type: "device",
      path: `${SCRATCH}/inst`,
    });

    expect(nothingThere).toStrictEqual({
      path: `${SCRATCH}/inst`,
      detail: "nothing to delete",
    });
  });
});

/**
 * The warnings one call raised, whatever it answered with. Read off the raw
 * result so an error's warnings count too.
 * @param tool - The tool to call
 * @param args - The call's arguments
 * @returns The `WARNING:` lines, in the order they came back
 */
async function warningsFrom(
  tool: string,
  args: Record<string, unknown>,
): Promise<string[]> {
  const raised = getToolWarnings(
    await ctx.client!.callTool({ name: tool, arguments: args }),
  );

  await sleep(100);

  return raised;
}

/**
 * One call's error message, asserted to have raised no warnings at all.
 * @param tool - The tool to call
 * @param args - The call's arguments
 * @returns The error it answered with
 */
async function errorFrom(
  tool: string,
  args: Record<string, unknown>,
): Promise<string> {
  const result = await ctx.client!.callTool({ name: tool, arguments: args });

  expect(getToolWarnings(result)).toStrictEqual([]);
  expect(isToolError(result)).toBe(true);
  await sleep(100);

  return getToolErrorMessage(result);
}

/**
 * One call's single entry, asserted to have raised no warnings at all.
 * @param tool - The tool to call
 * @param args - The call's arguments
 * @returns The entry it answered with
 */
async function entryFrom(
  tool: string,
  args: Record<string, unknown>,
): Promise<TargetEntry> {
  const { data, warnings } = parseToolResultWithWarnings<TargetEntry>(
    await ctx.client!.callTool({ name: tool, arguments: args }),
  );

  expect(warnings).toStrictEqual([]);
  await sleep(100);

  return data;
}

/**
 * One call's entries, asserted to have raised no warnings at all.
 * @param tool - The tool to call
 * @param args - The call's arguments
 * @returns The entries it answered with
 */
async function entriesFrom(
  tool: string,
  args: Record<string, unknown>,
): Promise<TargetEntry[]> {
  const { data, warnings } = parseToolResultWithWarnings<TargetEntry[]>(
    await ctx.client!.callTool({ name: tool, arguments: args }),
  );

  expect(warnings).toStrictEqual([]);
  await sleep(100);

  return data;
}

/**
 * The sends one entry reports.
 * @param entry - The target's entry
 * @returns Its sends, or an empty list when it reported none
 */
function sendsOf(entry: TargetEntry): SendEntry[] {
  return entry.sends ?? [];
}

/**
 * How the warnings name an object: its path and the id Live gave it this run.
 * @param tool - The read tool that owns the object
 * @param path - Producer Pal path to it
 * @returns `<path> (id <id>)`
 */
async function label(tool: string, path: string): Promise<string> {
  return `${path} (id ${await readIdAtPath(ctx.client!, tool, path)})`;
}
