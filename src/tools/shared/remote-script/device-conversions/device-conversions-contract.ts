// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

/**
 * The Node routes V8 calls to reach the remote script's `/track/to-drum-rack`
 * and `/device/drum-pad/to-track`.
 */
export const DEVICE_CONVERSION_ROUTES = {
  trackToDrumRack: "remoteScript.track.toDrumRack",
  drumPadToTrack: "remoteScript.device.drumPadToTrack",
} as const;

/** What `update-track`'s `convert` can make of a track. */
export const TRACK_CONVERT_TYPES = ["drum-rack"] as const;

export type TrackConvertType = (typeof TRACK_CONVERT_TYPES)[number];

/** The track whose devices go onto a new Drum Rack's pad: t0, t1... */
export interface TrackToDrumRackRequest {
  track: string;
}

/** Another track's routing, or its device's, that led to a removed track. */
export interface DependentRouting {
  /** The Live path of the track or device */
  path: string;
  routing: "input_routing" | "output_routing";
  /** The channel it was on, or null when its type had none */
  channel: string | null;
}

/** What that conversion answers. */
export interface TrackToDrumRackResult {
  /** Where the new track is now */
  track_index: number;
  /** Live deletes a source track that has no clips */
  source_removed: boolean;
  /**
   * The removed source's mixer, routing and monitoring settings the new track
   * didn't take, by Live API name. Only with a removed source, and absent from
   * an older script, which carries none.
   */
  not_carried?: string[];
  /** The names of the routing types in `not_carried`, by Live API name */
  lost_routing_types?: Record<string, string>;
  /**
   * The removed source's routing channels, by Live API name, for V8 to check:
   * Live settles which one the new track is on only on a later tick. Left out
   * when the new track had the same type and channel all along, when the type
   * has no channels, and when the type itself wasn't carried.
   */
  routing_channels?: Record<string, string>;
  /**
   * Other tracks' routings that led to the removed source, for V8 to check:
   * Live drops them within a tick or so. Absent from an older script.
   */
  dependent_routings?: DependentRouting[];
  /**
   * Whether the removed source's mixer had automation, which isn't carried.
   * Null when Live can't say: the track wasn't following the arrangement.
   */
  automation_lost?: boolean | null;
}

/** The pad to copy onto a new MIDI track: its Drum Rack's path, and its note. */
export interface DrumPadToTrackRequest {
  devicePath: string;
  note: number;
}

/** What that conversion answers: where the new track is. */
export interface DrumPadToTrackResult {
  track_index: number;
}
