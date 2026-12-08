// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { vi } from "vitest";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import {
  registerMockObject,
  type RegisteredMockObject,
} from "#src/test/mocks/mock-registry.ts";

export const FIRST = "100";
export const SECOND = "101";
/** 17|1 in beats: clear of both clips, so neither move self-overlaps. */
export const TARGET_BEATS = 64;

/**
 * Register an arrangement clip at a spot on track 0.
 * @param id - The clip's id
 * @param slot - Its place in the track's clip list
 * @param start - Where it starts, in beats
 * @param length - How long it is, in beats
 * @param props - Properties to set beside the defaults
 */
export function registerClip(
  id: string,
  slot: number,
  start: number,
  length: number,
  props: Record<string, unknown> = {},
): void {
  registerMockObject(id, {
    path: livePath.track(0).arrangementClip(slot),
    type: "Clip",
    properties: {
      is_arrangement_clip: 1,
      is_midi_clip: 1,
      start_time: start,
      end_time: start + length,
      signature_numerator: 4,
      signature_denominator: 4,
      ...props,
    },
  });
}

/**
 * Two arrangement clips on one track, both about to be moved to one position.
 * @param lengths - How long the first and second clip are, in beats
 * @param duplicateFails - Answer the duplicate with id 0, as a frozen track does
 * @param clipProps - Properties for every clip, over the defaults
 * @param trackProps - Properties for the track
 * @returns The track mock, which records the deletes and the duplicates
 */
export function setUpTwoClips(
  lengths: [number, number],
  duplicateFails = false,
  clipProps: Record<string, unknown> = {},
  trackProps: Record<string, unknown> = {},
): RegisteredMockObject {
  registerMockObject("live-set", {
    path: "live_set",
    type: "Song",
    properties: { signature_numerator: 4, signature_denominator: 4 },
  });
  registerClip(FIRST, 0, 0, lengths[0], clipProps);
  registerClip(SECOND, 1, 100, lengths[1], clipProps);

  const lengthOf = new Map([
    [`id ${FIRST}`, lengths[0]],
    [`id ${SECOND}`, lengths[1]],
  ]);
  let copies = 0;

  return registerMockObject("covers-track", {
    path: livePath.track(0),
    type: "Track",
    properties: { track_index: 0, ...trackProps },
    methods: {
      // Live answers a duplicate it silently declined — on a frozen track, say
      // — with an id that resolves to nothing.
      duplicate_clip_to_arrangement: (source) => {
        if (duplicateFails) {
          return ["id", 0];
        }

        const id = `copy-${String(++copies)}`;

        registerClip(
          id,
          copies + 1,
          TARGET_BEATS,
          lengthOf.get(String(source)) as number,
          clipProps,
        );

        return ["id", id];
      },
      delete_clip: () => null,
    },
  });
}

/**
 * The calls the track was made to, by method.
 * @param track - The track mock
 * @param method - The method
 * @returns The args of each call
 */
export function callsTo(
  track: RegisteredMockObject,
  method: string,
): unknown[][] {
  return vi
    .mocked(track.call)
    .mock.calls.filter(([name]) => name === method)
    .map(([, ...args]) => args);
}
