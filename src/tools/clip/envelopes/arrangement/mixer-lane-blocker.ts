// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

/** Why a track with no audio output takes no mixer automation. */
const NO_INSTRUMENT =
  "the track has no instrument, so its mixer can't be automated on the arrangement; add one first";

/**
 * Why the track's own volume, pan and sends can't have an arrangement lane.
 * Live writes none on a MIDI track with no audio output, though a session clip
 * there takes the same envelopes.
 * @param track - The track
 * @returns The reason, or undefined when they can
 */
export function mixerLaneBlocker(track: LiveAPI): string | undefined {
  return track.getProperty("has_audio_output") === 0
    ? NO_INSTRUMENT
    : undefined;
}
