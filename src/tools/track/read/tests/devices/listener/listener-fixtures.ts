// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { livePath } from "#src/shared/live-api-path-builders.ts";
import { children } from "#src/test/mocks/mock-live-api.ts";
import { registerMockObject } from "#src/test/mocks/mock-registry.ts";
import {
  installWrapper,
  registerWrapperDevice,
  type WrapperMessage,
} from "#src/tools/device/tests/helpers/plugin-host-wrapper-fixtures.ts";
import {
  type ListenerBand,
  type ListenerReply,
} from "../../../helpers/audio/listener-reading.ts";
import { mockTrackProperties } from "../../helpers/read-track-test-helpers.ts";

/** Answers a `listener_read` request, or null to stay silent. */
export type ListenerAnswer = (request: WrapperMessage) => object | null;

/** Live paths of the main track and the first tracks. */
export const MAIN = String(livePath.masterTrack());
export const T0 = String(livePath.track(0));
export const T1 = String(livePath.track(1));
export const T2 = String(livePath.track(2));
export const T3 = String(livePath.track(3));

interface ListenerTrack {
  /** Live path of the track */
  path: string;
  id: string;
  name?: string;
  mute?: boolean;
  /** Silenced because another track is soloed */
  soloedOut?: boolean;
  /** Id of the group track it sits in */
  groupId?: string;
  /** The fader's display value: dB, or "-inf" */
  volume?: number | string;
  /** Stereo pan, -1 to 1 */
  pan?: number;
  /** Split-stereo pans of the left and right channels */
  split?: [number, number];
  /** A MIDI track with no instrument: it sends out no audio */
  noAudio?: boolean;
  frozen?: boolean;
  /** A group track */
  group?: boolean;
  /** What its listener answers; leave out for a track with no listener */
  listener?: ListenerAnswer;
  /** A Max audio effect that isn't a listener, placed before the listener */
  otherMaxEffect?: boolean;
  /** A native Live device, placed first */
  nativeDevice?: boolean;
  /** A native Live device, placed after the listener */
  deviceAfter?: boolean;
}

/** dBFS per band in a default reading. */
/** The line before the last: where a change goes, since the fader is after it. */
export const FADER_AFTER =
  "To change what a listener measures, use a device before it (a Utility for level or pan): the track's fader, pan and mute come after it.";

/** The line that ends every audio reply with a reading. */
export const CLEAN_UP =
  "When the user is done, delete the listeners you added (ppal-delete): they cost CPU while Live plays.";

/** The line a reading gets when devices sit after the listener. */
export const NOT_LAST =
  "This listener isn't last in the chain, so it doesn't hear the devices after it: move it to the end (ppal-update-device toPath), unless you're measuring the input to the device after it.";

export const BANDS: Record<ListenerBand, number> = {
  sub: -30,
  bass: -24,
  lmid: -26,
  mid: -27,
  pres: -30,
  bril: -33,
  air: -36,
};

/**
 * A listener's reply with every field, for the bars given.
 * @param range - The bars read
 * @param overrides - Fields that differ
 * @returns The reply
 */
export function reading(
  range: [number, number],
  overrides: Partial<ListenerReply> = {},
): ListenerReply {
  return {
    success: true,
    listener: true,
    range,
    measuredBars: range[0] === range[1] ? `${range[0]}` : range.join("-"),
    allBars: "1-4",
    seconds: 7.3,
    peak: -3,
    lufs: -16,
    crest: 15,
    corr: 0.8,
    lowCorr: 1,
    width: { lo: -20, mid: -10, hi: -8 },
    absBands: BANDS,
    bands: {
      sub: -14,
      bass: -8,
      lmid: -10,
      mid: -11,
      pres: -14,
      bril: -17,
      air: -20,
    },
    tilt: -3,
    clipped: 0,
    ...overrides,
  };
}

/**
 * Register tracks whose listeners answer over the plug-in host bus, and the
 * Live Set's track list.
 * @param tracks - The tracks; the main track may be among them
 * @returns The requests the bus heard
 */
export function setupListenerTracks(tracks: ListenerTrack[]): WrapperMessage[] {
  const answers = new Map<string, ListenerAnswer>();

  for (const track of tracks) {
    const devices: string[] = [];

    if (track.nativeDevice === true) {
      const id = `${track.id}-native`;

      registerMockObject(id, {
        path: `${track.path} devices 8`,
        type: "Device",
        properties: { name: "EQ Eight", class_name: "Eq8" },
      });
      devices.push(id);
    }

    if (track.otherMaxEffect === true) {
      const id = `${track.id}-other`;

      registerWrapperDevice({ id, path: `${track.path} devices 9` });
      devices.push(id);
    }

    if (track.listener != null) {
      const id = `${track.id}-listener`;

      registerWrapperDevice({
        id,
        path: `${track.path} devices ${devices.length}`,
        name: "PPal Listener",
      });
      answers.set(id, track.listener);
      devices.push(id);
    }

    if (track.deviceAfter === true) {
      const id = `${track.id}-after`;

      registerMockObject(id, {
        path: `${track.path} devices 7`,
        type: "Device",
        properties: { name: "Reverb", class_name: "Reverb" },
      });
      devices.push(id);
    }

    registerMockObject(track.id, {
      path: track.path,
      type: "Track",
      properties: mockTrackProperties({
        name: track.name ?? track.id,
        mute: track.mute === true ? 1 : 0,
        muted_via_solo: track.soloedOut === true ? 1 : 0,
        group_track: ["id", track.groupId ?? 0],
        devices: children(...devices),
        has_audio_output: track.noAudio === true ? 0 : 1,
        is_frozen: track.frozen === true ? 1 : 0,
        is_foldable: track.group === true ? 1 : 0,
      }),
    });
    registerMixer(track);
  }

  const inSet = (prefix: string): string[] =>
    tracks.filter((t) => t.path.startsWith(prefix)).map((t) => t.id);

  registerMockObject("live_set", {
    path: livePath.liveSet,
    type: "Song",
    properties: {
      tracks: children(...inSet("live_set tracks")),
      return_tracks: children(...inSet("live_set return_tracks")),
    },
  });

  // A device that isn't a listener never answers.
  return installWrapper({
    listener_read: (request) =>
      answers.get(String(request.deviceId))?.(request) as WrapperMessage,
  });
}

// The track's fader and pan.
function registerMixer(track: ListenerTrack): void {
  const mixer = `${track.path} mixer_device`;

  const param = (name: string, properties: Record<string, unknown>): void => {
    registerMockObject(`${track.id}-${name}`, {
      path: `${mixer} ${name}`,
      type: "DeviceParameter",
      properties,
    });
  };

  registerMockObject(`${track.id}-mixer`, {
    path: mixer,
    type: "MixerDevice",
    properties: { panning_mode: track.split == null ? 0 : 1 },
  });
  param("volume", { display_value: track.volume ?? 0 });
  param("panning", { value: track.pan ?? 0 });
  param("left_split_stereo", { value: track.split?.[0] ?? -1 });
  param("right_split_stereo", { value: track.split?.[1] ?? 1 });
}

/**
 * A listener that measured bars 1-4 and reads back whatever range it's asked.
 * @param overrides - Fields that differ from {@link reading}
 * @returns The answer
 */
export function listenerOf(
  overrides: Partial<ListenerReply> = {},
): ListenerAnswer {
  return (request) =>
    reading([Number(request.from ?? 1), Number(request.to ?? 4)], overrides);
}
