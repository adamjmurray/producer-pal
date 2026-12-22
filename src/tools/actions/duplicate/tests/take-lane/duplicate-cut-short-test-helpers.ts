// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

/** Mocks for a re-created copy that is cut to its length in the holding area. */

import { expect } from "vitest";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import {
  lookupMockObject,
  registerMockObject,
  type RegisteredMockObject,
} from "#src/test/mocks/mock-registry.ts";
import {
  createShortenedClipInHoldingMock,
  moveClipFromHoldingMock,
} from "../setup.ts";
import { SOURCE_NOTE } from "../../helpers/duplicate-take-lane-test-helpers.ts";

/** The holding-area copy the mocked createShortenedClipInHolding returns. */
export const PIECE_ID = "holding_clip_id";

/**
 * Register the holding-area copy a cut-short copy is made from.
 * @param lengthBeats - How long the cut copy is
 * @param midi - Whether it is a MIDI clip; an audio one has a sample
 */
function registerCutPiece(lengthBeats: number, midi: boolean): void {
  registerMockObject(PIECE_ID, {
    path: livePath.track(0).arrangementClip(99),
    type: "Clip",
    properties: {
      is_arrangement_clip: 1,
      is_midi_clip: midi ? 1 : 0,
      is_audio_clip: midi ? 0 : 1,
      ...(!midi && { file_path: "/s/loop.wav", warping: 0 }),
      start_time: 400,
      end_time: 400 + lengthBeats,
      length: lengthBeats,
      loop_start: 0,
      loop_end: lengthBeats,
      start_marker: 0,
      end_marker: lengthBeats,
      looping: 0,
      signature_numerator: 4,
      signature_denominator: 4,
    },
    methods: {
      get_notes_extended: () => JSON.stringify({ notes: [SOURCE_NOTE] }),
    },
  });
}

/**
 * Make the holding area cut each copy to the length it is asked for: the cut
 * copy is registered as a real clip, and one moved onto the main lane stays
 * there, so later copies can be checked against it.
 * @param track - The track the moved clips land on
 * @param midi - Whether the copies are MIDI clips; an audio one has a sample
 */
export function cutCopiesInHolding(
  track: RegisteredMockObject,
  midi = true,
): void {
  let cutTo = 0;

  createShortenedClipInHoldingMock.mockImplementation(
    (_source, _track, lengthBeats = 0) => {
      cutTo = lengthBeats;
      registerCutPiece(lengthBeats, midi);

      return { holdingClipId: PIECE_ID };
    },
  );
  // Placed the way Live creates a clip: it lands on the track's own lane list,
  // clearing the clips it covers.
  moveClipFromHoldingMock.mockImplementation((_id, _track, start) => {
    const create = track.methods.create_midi_clip as (
      ...args: unknown[]
    ) => [string, string];
    const [, id] = create(start, cutTo);

    return LiveAPI.from(id) as never;
  });
}

/**
 * Check the holding area was asked to cut a MIDI copy to a length.
 * @param lengthBeats - The length it is cut to
 * @param holdingStart - Where in the holding area it goes; any beat by default
 */
export function expectCutInHolding(
  lengthBeats: number,
  holdingStart: unknown = expect.any(Number),
): void {
  expect(createShortenedClipInHoldingMock).toHaveBeenCalledWith(
    expect.anything(),
    expect.anything(),
    lengthBeats,
    holdingStart,
    true,
    expect.anything(),
  );
}

/**
 * @param lanePath - A track (its main lane) or a take lane
 * @returns Where each arrangement clip on it starts, in order
 */
export function clipStartsOn(
  lanePath: Parameters<typeof lookupMockObject>[1],
): number[] {
  const lane = lookupMockObject(undefined, lanePath);
  const ids = (lane?.properties.arrangement_clips ?? []) as string[];

  return ids
    .filter((id) => id !== "id")
    .map((id) => lookupMockObject(id)?.properties.start_time as number)
    .toSorted((x, y) => x - y);
}
