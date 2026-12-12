// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// What the call says once every target has had its turn, about a clip a later
// landing of the same call cleared. The write loop is stood in for: the entries
// and landings are what the loop leaves behind, in the order it can leave them.

import { describe, expect, it, vi } from "vitest";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import { setupSelectMock } from "#src/test/focus-test-helpers.ts";
import {
  deleteMockObject,
  registerMockObject,
} from "#src/test/mocks/mock-registry.ts";
import { type ClipResult } from "#src/tools/clip/helpers/clip-results.ts";
import { newClipRun } from "#src/tools/clip/update/helpers/call/clip-run.ts";
import { type ClipCall } from "#src/tools/clip/update/helpers/call/parse-clip-call.ts";
import { type ClipPayload } from "#src/tools/clip/update/helpers/call/resolve-clip-targets.ts";
import { settleClipUpdate } from "#src/tools/clip/update/helpers/call/settle-clip-update.ts";
import { type LaneView } from "#src/tools/shared/arrangement/helpers/arrangement-lane-view.ts";
import { recordLandedClip } from "#src/tools/shared/clip/landings/landing-log.ts";
import {
  type Call,
  type Done,
  type Outcome,
  type Target,
} from "#src/tools/shared/write-pipeline/write-pipeline-types.ts";

vi.mock(import("#src/tools/session/select.ts"), () => ({
  select: vi.fn(),
}));

const LANE = { trackIndex: 0, takeLane: null } as const;

/** Where the clip that was cleared sat, as the call read it before writing. */
const WAS_AT = {
  lane: { kind: "track", trackIndex: 0 },
  start: 0,
  end: 16,
  order: -1,
} as const;

/** The clip a later landing clears, which the call holds until then. */
function registerClearedClip(id: string): void {
  registerMockObject(id, {
    path: livePath.track(0).arrangementClip(0),
    type: "Clip",
  });
}

/** A clip the call wrote, at the start it was sent to. */
function registerLandedClip(id: string): void {
  registerMockObject(id, {
    path: livePath.track(0).arrangementClip(1),
    type: "Clip",
    properties: { is_arrangement_clip: 1, start_time: 8, end_time: 24 },
  });
}

/**
 * A target that names a clip, and what the call asks of its span.
 * @param id - The clip's id
 * @param asks - What the target is to have done to the clip
 * @returns The target
 */
function target(
  id: string,
  asks: Partial<ClipPayload> = {},
): Target<ClipPayload> {
  return {
    named: { param: "id", value: id },
    key: id,
    data: {
      clip: LiveAPI.from(id),
      destination: null,
      startBeats: null,
      lengthBeats: null,
      span: null,
      ...asks,
    } as ClipPayload,
  } as Target<ClipPayload>;
}

/** A target that names no clip. */
function skipTarget(): Target<ClipPayload> {
  return {
    named: { param: "id", value: "nope" },
    skip: 'id "nope" does not exist',
  } as Target<ClipPayload>;
}

/** An entry as the writes leave it, a skip's included. */
type Entry = Partial<ClipResult> & { ok?: boolean };

interface Settled {
  entries: Entry[];
}

/**
 * Settle a call whose first target was cleared by the landing of the second.
 * @param targets - The call's targets, the first one's clip cleared
 * @param entries - Their entries, as the writes left them
 * @param outcomes - What came of each
 * @param focus - Whether the call asked for focus
 * @returns The entries after settling
 */
function settle(
  targets: Array<Target<ClipPayload>>,
  entries: Entry[],
  outcomes: Outcome[],
  focus = false,
): Settled {
  // The landing that went over it has cleared it by now.
  deleteMockObject("cleared");

  const run = newClipRun({
    lanes: { clips: () => [], clipChanged: vi.fn() } as unknown as LaneView,
  });

  recordLandedClip(run.landings, LANE, 8, { id: "landed", length: 16 });

  const done = {
    targets,
    checked: { sent: {}, args: { focus } } as unknown as ClipCall,
    entries,
    pieces: entries.map(() => []),
    outcomes,
    shortened: new Set<number>(),
  } as unknown as Done<ClipPayload, ClipCall, ClipResult>;

  settleClipUpdate(run, done, { ignored: vi.fn() } as unknown as Call);

  return { entries };
}

const CLEARED = { id: "cleared", path: "t0[1|1]" };
const LANDED = { id: "landed", path: "t0[3|1]" };

describe("settleClipUpdate - a clip with no landing record that a later landing cleared", () => {
  const selectMock = setupSelectMock();

  // A write the call asked for, whichever of its params asked for it.
  it.each<[string, Partial<ClipPayload>]>([
    ["a start", { startBeats: 16 }],
    ["a length", { lengthBeats: 16 }],
    ["a destination", { destination: { kind: "track", trackIndex: 0 } }],
  ])("names the landing that went over it, for %s", (_ask, asks) => {
    registerClearedClip("cleared");
    registerLandedClip("landed");

    const { entries } = settle(
      [
        target("cleared", { ...asks, span: WAS_AT }),
        target("landed", { ...asks }),
      ],
      [{ ...CLEARED }, { ...LANDED }],
      ["written", "written"],
    );

    expect(entries[0]).toStrictEqual({
      path: "t0[1|1]",
      detail: "overwritten later in this call by t0[3|1]",
    });
    expect(entries[1]).toStrictEqual(LANDED);
  });

  it("still does when the call also names a clip that does not exist", () => {
    registerClearedClip("cleared");
    registerLandedClip("landed");

    const { entries } = settle(
      [
        target("cleared", { startBeats: 16, span: WAS_AT }),
        skipTarget(),
        target("landed", { startBeats: 16 }),
      ],
      [
        { ...CLEARED },
        { id: "nope", ok: false, detail: 'id "nope" does not exist' },
        { ...LANDED },
      ],
      ["written", "skipped", "written"],
    );

    expect(entries[0]?.detail).toBe(
      "overwritten later in this call by t0[3|1]",
    );
  });

  it("says nothing of a call that wrote no span", () => {
    registerClearedClip("cleared");
    registerLandedClip("landed");

    const { entries } = settle(
      [target("cleared"), target("landed")],
      [{ ...CLEARED }, { ...LANDED }],
      ["written", "written"],
    );

    expect(entries[0]).toStrictEqual(CLEARED);
  });

  it("focuses the last clip that still has an id when the last one written was cleared", () => {
    registerClearedClip("cleared");
    registerLandedClip("landed");

    settle(
      [
        target("landed", { startBeats: 16 }),
        target("cleared", { startBeats: 16, span: WAS_AT }),
      ],
      [{ ...LANDED }, { ...CLEARED }],
      ["written", "written"],
      true,
    );

    expect(selectMock.get()).toHaveBeenCalledExactlyOnceWith({
      id: "landed",
      detailView: "clip",
    });
  });
});
