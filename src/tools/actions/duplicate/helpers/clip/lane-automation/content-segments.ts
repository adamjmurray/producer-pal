// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { SAME_TIME_EPSILON } from "#src/shared/config.ts";

/** A session clip's markers, in beats. */
export interface ClipMarkers {
  looping: boolean;
  loopStart: number;
  loopEnd: number;
  startMarker: number;
}

/** A stretch of clip content, and where in the copy it plays. */
export interface ContentSegment {
  /** Content start, in clip beats */
  from: number;
  /** Content end, in clip beats */
  to: number;
  /** Beats into the copy where it plays */
  at: number;
}

/**
 * The content playback goes through over `lengthBeats` of arrangement. A looped
 * clip plays from its start marker to the loop end (the pre-roll included),
 * then wraps to the loop start for the rest. An unlooped clip plays on from its
 * start marker. A lengthened copy plays the same way, as one long looped clip.
 * @param markers - The clip's markers
 * @param lengthBeats - How long the copy plays
 * @param skipBeats - Beats of playback the copy leaves off its front
 * @yields The stretches in playing order, each cut so none passes the length.
 *   Made one at a time, so a very long length costs no memory up front.
 */
export function* contentSegments(
  markers: ClipMarkers,
  lengthBeats: number,
  skipBeats = 0,
): Generator<ContentSegment, void> {
  for (const { from, to, at } of playedSegments(
    markers,
    skipBeats + lengthBeats,
  )) {
    const cut = Math.max(skipBeats - at, 0);

    if (to - from - cut > SAME_TIME_EPSILON) {
      yield { from: from + cut, to, at: at + cut - skipBeats };
    }
  }
}

/**
 * The parts of a clip's content a copy plays, each once however often it loops.
 * @param markers - The clip's markers
 * @param lengthBeats - How long the copy plays
 * @param skipBeats - Beats of playback the copy leaves off its front
 * @returns The parts, in clip beats
 */
export function contentSpans(
  markers: ClipMarkers,
  lengthBeats: number,
  skipBeats?: number,
): { from: number; to: number }[] {
  const spans = new Map<string, { from: number; to: number }>();

  for (const { from, to } of contentSegments(markers, lengthBeats, skipBeats)) {
    spans.set(`${from}:${to}`, { from, to });
  }

  return [...spans.values()];
}

/**
 * @param markers - The clip's markers
 * @param lengthBeats - How long playback runs
 * @yields The stretches playback goes through from the clip's start
 */
function* playedSegments(
  markers: ClipMarkers,
  lengthBeats: number,
): Generator<ContentSegment, void> {
  const { looping, loopStart, loopEnd, startMarker } = markers;

  if (!looping) {
    yield { from: startMarker, to: startMarker + lengthBeats, at: 0 };

    return;
  }

  const loopLength = loopEnd - loopStart;

  // No loop to wrap around: there is nothing playback could repeat.
  if (loopLength <= SAME_TIME_EPSILON) {
    return;
  }

  let at = 0;

  // The first pass starts at the start marker; every later one at the loop
  // start. A start marker at or past the loop end leaves nothing of the first.
  for (let first = true; lengthBeats - at > SAME_TIME_EPSILON; first = false) {
    const from = first ? startMarker : loopStart;
    const length = Math.min(loopEnd - from, lengthBeats - at);

    if (length > SAME_TIME_EPSILON) {
      const segment = {
        from,
        to: length === loopEnd - from ? loopEnd : from + length,
        at,
      };

      at += length;
      yield segment;
    }
  }
}
