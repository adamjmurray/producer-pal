// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

// String constants for include options
const DRUM_MAP = "drum-map";
const CLIP_NOTES = "notes";
const MIDI_EFFECTS = "midi-effects";
const INSTRUMENTS = "instruments";
const AUDIO_EFFECTS = "audio-effects";
const SESSION_CLIPS = "session-clips";
const ARRANGEMENT_CLIPS = "arrangement-clips";
const TRACKS = "tracks";
const SAMPLE = "sample";
const TIMING = "timing";
const WARP = "warp";
const ENVELOPES = "envelopes";
const SAMPLE_AUDIO = "sample-audio";
const DEVICES = "devices";
const AVAILABLE_ROUTINGS = "available-routings";
const COLOR = "color";
const CLIPS = "clips";
const MIXER = "mixer";
const LOCATORS = "locators";
const RECORDING = "recording";

/** The read tools that take `include`, by what they read. */
type IncludeToolType = "song" | "track" | "scene" | "clip";

/**
 * All available include options mapped by tool type. Each read tool's `.def.ts`
 * publishes exactly its own list plus '*' — see the meta test that holds them
 * in step.
 */
export const ALL_INCLUDE_OPTIONS: Record<IncludeToolType, string[]> = {
  song: ["scenes", "routings", TRACKS, COLOR, MIXER, LOCATORS, RECORDING],
  track: [
    SESSION_CLIPS,
    ARRANGEMENT_CLIPS,
    CLIP_NOTES,
    TIMING,
    SAMPLE,
    DEVICES,
    DRUM_MAP,
    "routings",
    AVAILABLE_ROUTINGS,
    MIXER,
    COLOR,
    WARP,
  ],
  scene: [CLIPS, CLIP_NOTES, SAMPLE, COLOR, TIMING, WARP],
  clip: [CLIP_NOTES, SAMPLE, COLOR, TIMING, WARP],
};

/**
 * Options a read tool publishes that '*' never turns on, because they cost more
 * than a Live read: the caller has to ask for them by name.
 */
export const OPT_IN_ONLY_INCLUDE_OPTIONS: Partial<
  Record<IncludeToolType, string[]>
> = {
  clip: [ENVELOPES, SAMPLE_AUDIO],
  // Every track would answer, mostly "add an analyzer first".
  track: ["audio-analysis"],
};

export interface IncludeFlags {
  includeDrumMap: boolean;
  includeClipNotes: boolean;
  includeScenes: boolean;
  includeMidiEffects: boolean;
  includeInstruments: boolean;
  includeAudioEffects: boolean;
  includeRoutings: boolean;
  includeAvailableRoutings: boolean;
  includeSessionClips: boolean;
  includeArrangementClips: boolean;
  includeClips: boolean;
  includeTracks: boolean;
  includeDevices: boolean;
  includeColor: boolean;
  includeSample: boolean;
  includeTiming: boolean;
  includeWarp: boolean;
  includeEnvelopes: boolean;
  includeSampleAudio: boolean;
  includeMixer: boolean;
  includeLocators: boolean;
  includeRecording: boolean;
}

/**
 * Parse include array format and return boolean flags for each option
 * @param includeArray - Array of kebab-case include options
 * @param defaults - Default values for each parameter
 * @returns Object with boolean include* properties
 */
export function parseIncludeArray(
  includeArray: string[] | undefined,
  defaults: Partial<IncludeFlags> = {},
): IncludeFlags {
  // If no include array is provided (undefined), use defaults
  if (includeArray == null) {
    return {
      includeDrumMap: Boolean(defaults.includeDrumMap),
      includeClipNotes: Boolean(defaults.includeClipNotes),
      includeScenes: Boolean(defaults.includeScenes),
      includeMidiEffects: Boolean(defaults.includeMidiEffects),
      includeInstruments: Boolean(defaults.includeInstruments),
      includeAudioEffects: Boolean(defaults.includeAudioEffects),
      includeDevices: Boolean(defaults.includeDevices),
      includeRoutings: Boolean(defaults.includeRoutings),
      includeAvailableRoutings: Boolean(defaults.includeAvailableRoutings),
      includeSessionClips: Boolean(defaults.includeSessionClips),
      includeArrangementClips: Boolean(defaults.includeArrangementClips),
      includeClips: Boolean(defaults.includeClips),
      includeTracks: Boolean(defaults.includeTracks),
      includeSample: Boolean(defaults.includeSample),
      includeColor: Boolean(defaults.includeColor),
      includeTiming: Boolean(defaults.includeTiming),
      includeWarp: Boolean(defaults.includeWarp),
      includeEnvelopes: Boolean(defaults.includeEnvelopes),
      includeSampleAudio: Boolean(defaults.includeSampleAudio),
      includeMixer: Boolean(defaults.includeMixer),
      includeLocators: Boolean(defaults.includeLocators),
      includeRecording: Boolean(defaults.includeRecording),
    };
  }

  // Expand shortcuts and '*' to concrete options
  const expandedIncludes = expandWildcardIncludes(includeArray, defaults);
  const includeSet = new Set(expandedIncludes);

  const hasScenes = includeSet.has("scenes");

  // If an empty array was explicitly provided, return all false
  if (includeArray.length === 0) {
    return {
      includeDrumMap: false,
      includeClipNotes: false,
      includeScenes: false,
      includeMidiEffects: false,
      includeInstruments: false,
      includeAudioEffects: false,
      includeDevices: false,
      includeRoutings: false,
      includeAvailableRoutings: false,
      includeSessionClips: false,
      includeArrangementClips: false,
      includeClips: false,
      includeTracks: false,
      includeSample: false,
      includeColor: false,
      includeTiming: false,
      includeWarp: false,
      includeEnvelopes: false,
      includeSampleAudio: false,
      includeMixer: false,
      includeLocators: false,
      includeRecording: false,
    };
  }

  return {
    includeDrumMap: includeSet.has(DRUM_MAP),
    includeClipNotes: includeSet.has(CLIP_NOTES),
    includeScenes: hasScenes,
    includeMidiEffects: includeSet.has(MIDI_EFFECTS),
    includeInstruments: includeSet.has(INSTRUMENTS),
    includeAudioEffects: includeSet.has(AUDIO_EFFECTS),
    includeDevices: includeSet.has(DEVICES),
    includeRoutings: includeSet.has("routings"),
    includeAvailableRoutings: includeSet.has(AVAILABLE_ROUTINGS),
    includeSessionClips: includeSet.has(SESSION_CLIPS),
    includeArrangementClips: includeSet.has(ARRANGEMENT_CLIPS),
    includeClips: includeSet.has(CLIPS),
    includeTracks: includeSet.has(TRACKS),
    includeSample: includeSet.has(SAMPLE),
    includeColor: includeSet.has(COLOR),
    includeTiming: includeSet.has(TIMING),
    includeWarp: includeSet.has(WARP),
    includeEnvelopes: includeSet.has(ENVELOPES),
    includeSampleAudio: includeSet.has(SAMPLE_AUDIO),
    includeMixer: includeSet.has(MIXER),
    includeLocators: includeSet.has(LOCATORS),
    includeRecording: includeSet.has(RECORDING),
  };
}

/**
 * Mapping of flag properties to their include option strings
 */
const FLAG_TO_OPTION: [keyof IncludeFlags, string][] = [
  ["includeDrumMap", DRUM_MAP],
  ["includeClipNotes", CLIP_NOTES],
  ["includeScenes", "scenes"],
  ["includeMidiEffects", MIDI_EFFECTS],
  ["includeInstruments", INSTRUMENTS],
  ["includeAudioEffects", AUDIO_EFFECTS],
  ["includeDevices", DEVICES],
  ["includeRoutings", "routings"],
  ["includeAvailableRoutings", AVAILABLE_ROUTINGS],
  ["includeSessionClips", SESSION_CLIPS],
  ["includeArrangementClips", ARRANGEMENT_CLIPS],
  ["includeClips", CLIPS],
  ["includeTracks", TRACKS],
  ["includeSample", SAMPLE],
  ["includeColor", COLOR],
  ["includeTiming", TIMING],
  ["includeWarp", WARP],
  ["includeEnvelopes", ENVELOPES],
  ["includeSampleAudio", SAMPLE_AUDIO],
  ["includeMixer", MIXER],
  ["includeLocators", LOCATORS],
  ["includeRecording", RECORDING],
];

/**
 * Convert include flags back to an array format
 * @param includeFlags - Object with boolean include* properties
 * @returns Array of include options
 */
export function includeArrayFromFlags(
  includeFlags: Partial<IncludeFlags>,
): string[] {
  const flagsRecord = includeFlags as Record<string, boolean | undefined>;

  return FLAG_TO_OPTION.filter(([flag]) => flagsRecord[flag]).map(
    ([, option]) => option,
  );
}

/**
 * Default include parameters for read-live-set tool
 */
export const READ_SONG_DEFAULTS: Partial<IncludeFlags> = {
  includeScenes: false,
  includeRoutings: false,
  includeTracks: false,
  includeColor: false,
  includeMixer: false,
  includeLocators: false,
  includeRecording: false,
};

/**
 * Default include parameters for read-track tool
 */
export const READ_TRACK_DEFAULTS: Partial<IncludeFlags> = {
  includeDrumMap: false,
  includeClipNotes: false,
  includeDevices: false,
  includeMidiEffects: false,
  includeInstruments: false,
  includeAudioEffects: false,
  includeRoutings: false,
  includeAvailableRoutings: false,
  includeSessionClips: false,
  includeArrangementClips: false,
  includeSample: false,
  includeColor: false,
  includeTiming: false,
  includeWarp: false,
  includeMixer: false,
};

/**
 * Default include parameters for read-scene tool
 */
export const READ_SCENE_DEFAULTS: Partial<IncludeFlags> = {
  includeClips: false,
  includeClipNotes: false,
  includeSample: false,
  includeColor: false,
  includeTiming: false,
  includeWarp: false,
};

/**
 * Default include parameters for read-clip tool
 */
export const READ_CLIP_DEFAULTS: Partial<IncludeFlags> = {
  includeClipNotes: false,
  includeSample: false,
  includeColor: false,
  includeTiming: false,
  includeWarp: false,
  includeEnvelopes: false,
  includeSampleAudio: false,
};

/**
 * Expand '*' to the concrete options of the tool the defaults belong to.
 *
 * A tool forwarding its include array to a nested read must expand it FIRST:
 * the nested read expands '*' against its own option list, so a bare '*' turns
 * on options the outer tool never published (that is how read-track returned
 * warp data it rejected by name).
 * @param includeArray - Include options that may contain '*'
 * @param defaults - Default values to determine tool type from structure
 * @returns Expanded array with '*' replaced by concrete options
 */
export function expandWildcardIncludes(
  includeArray: string[] | undefined,
  defaults: Partial<IncludeFlags>,
): string[] | undefined {
  if (includeArray == null || !includeArray.includes("*")) {
    return includeArray;
  }

  // Determine tool type from defaults structure to get appropriate options
  let toolType: IncludeToolType;

  if (defaults.includeTracks !== undefined) {
    toolType = "song";
  } else if (defaults.includeSessionClips !== undefined) {
    toolType = "track";
  } else if (defaults.includeClips !== undefined) {
    toolType = "scene";
  } else if (defaults.includeClipNotes !== undefined) {
    toolType = "clip";
  } else {
    toolType = "song"; // fallback
  }

  const allOptions = ALL_INCLUDE_OPTIONS[toolType];

  // Create set with all non-'*' options plus all available options
  const expandedSet = new Set(includeArray.filter((option) => option !== "*"));

  for (const option of allOptions) {
    expandedSet.add(option);
  }

  return Array.from(expandedSet);
}
