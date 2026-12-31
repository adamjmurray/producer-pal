// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { abletonBeatsToBarBeat } from "#src/notation/barbeat/time/barbeat-time.ts";
import { SAME_TIME_EPSILON } from "#src/shared/config.ts";
import { errorMessage } from "#src/shared/error-message.ts";
import { emitWarning } from "#src/shared/max/v8-max-console.ts";
import {
  createAndDeleteTempClip,
  removeTempArrangementClip,
} from "#src/tools/shared/arrangement/helpers/scratch-clips.ts";
import { songMeter } from "#src/tools/shared/validation/helpers/song-meter.ts";
import { pathPrefix } from "#src/tools/shared/validation/object-path-for-api.ts";

const TEMP_CLIP_BEATS = 1;

/** What moving the start position for a recording needs to know. */
export interface RecordingStart {
  /** The tracks it records; a temp clip goes on the first that can hold one */
  armed: ReadonlyArray<{ id: string }>;
  /** The silent file a temp clip on an audio track is made from */
  silenceWavPath?: string;
}

/**
 * Move the start position to where a recording is to start, or refuse: Live
 * ignores one past `song_length` without a word, and the take would then go
 * over what is at the old position. Past the end, Live takes the position only
 * while a clip is there, and keeps it once the clip is gone.
 * @param liveSet - LiveAPI instance for live_set
 * @param startBeats - Where the call asked to start
 * @param recording - What the recording takes in
 * @throws Error when Live won't start there
 */
export function reachRecordingStart(
  liveSet: LiveAPI,
  startBeats: number,
  recording: RecordingStart,
): void {
  liveSet.set("start_time", startBeats);

  if (startsAt(liveSet, startBeats)) {
    return;
  }

  const { numerator, denominator } = songMeter();
  const asked = abletonBeatsToBarBeat(startBeats, numerator, denominator);
  // A return track has no index, and takes no temp clip.
  const track = recording.armed
    .map(({ id }) => LiveAPI.from(id))
    .find(({ trackIndex }) => trackIndex != null);

  if (track == null) {
    throw new Error(
      `nothing recorded: no audio or MIDI track is armed, and Live won't start at ${asked}`,
    );
  }

  let reason = "";

  // Only past the end of the song: anywhere else the clip could cut the user's.
  if (startBeats > (liveSet.getProperty("song_length") as number)) {
    try {
      moveStartUnderTempClip(liveSet, startBeats, track, {
        asked,
        silenceWavPath: recording.silenceWavPath as string,
      });
    } catch (error) {
      reason = ` (${errorMessage(error)})`;
    }

    if (startsAt(liveSet, startBeats)) {
      return;
    }
  }

  throw new Error(`nothing recorded: Live won't start at ${asked}${reason}`);
}

// --- Helpers below main export ---

/**
 * Write the start position while a temp clip there makes the song long enough.
 * A clip that can't be removed is a warning, since the recording can still run.
 * @param liveSet - LiveAPI instance for live_set
 * @param startBeats - Where to start
 * @param track - The track the clip goes on
 * @param options - The rest
 * @param options.asked - The position in bar|beat
 * @param options.silenceWavPath - For the clip on an audio track
 */
function moveStartUnderTempClip(
  liveSet: LiveAPI,
  startBeats: number,
  track: LiveAPI,
  { asked, silenceWavPath }: { asked: string; silenceWavPath: string },
): void {
  const trackPath = pathPrefix(track);

  createAndDeleteTempClip(
    track,
    startBeats,
    TEMP_CLIP_BEATS,
    (track.getProperty("has_midi_input") as number) > 0,
    {
      silenceWavPath,
      reportScratch: (message) => emitWarning(`${trackPath}: ${message}`),
    },
    (id) => {
      try {
        liveSet.set("start_time", startBeats);
      } finally {
        // By id: the take is about to sit at the same position.
        removeTempArrangementClip(track, id, (message) =>
          emitWarning(`clip id ${id} on ${trackPath} at ${asked}: ${message}`),
        );
      }
    },
  );
}

/**
 * @param liveSet - LiveAPI instance for live_set
 * @param beats - A song position
 * @returns Whether the next play starts there
 */
function startsAt(liveSet: LiveAPI, beats: number): boolean {
  const now = liveSet.getProperty("start_time") as number;

  return Math.abs(now - beats) < SAME_TIME_EPSILON;
}
