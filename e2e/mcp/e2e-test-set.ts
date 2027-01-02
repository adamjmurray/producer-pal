// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

// Fixtures the MCP e2e suites share: the Live Sets they open, the default Set's
// track indexes, and the sample files tests load. Import these instead of
// writing the value again; each Set's layout is in e2e/live-sets/specs/.

import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { liveAppVersion } from "#evals/scenarios/helpers/open-live-set/live-app/live-app-major-version.ts";
import { ABLETON_APP } from "#evals/scenarios/helpers/open-live-set/ableton-app.ts";

/** Opened before each test unless a suite names another Set. */
export const LIVE_SET_PATH =
  "e2e/live-sets/e2e-test-set Project/e2e-test-set.als";

/** Nested racks, macro-mapped params, rack return chains. */
export const RACKS_TEST_PATH =
  "e2e/live-sets/racks-test Project/racks-test.als";

/** Frozen tracks and nested group tracks. */
export const TRACKS_TEST_PATH =
  "e2e/live-sets/tracks-test Project/tracks-test.als";

/** A second Set in tracks-test's folder, saved with stale project context. */
export const TRACKS_TEST_TWIN_PATH =
  "e2e/live-sets/tracks-test Project/tracks-test-twin.als";

/** The Producer Pal device inside a drum pad, and nowhere else. */
export const PPAL_DRUM_PAD_PATH =
  "e2e/live-sets/ppal-drum-pad Project/ppal-drum-pad.als";

/** Live 13 features: step sequencer and envelope clips, fixed-chain racks. Live 12 can't open it. */
export const LIVE_13_TEST_PATH =
  "e2e/live-sets/live-13-test Project/live-13-test.als";

/** t8 "9-MIDI": no clips, no devices, No Output. The scratch track. */
export const EMPTY_MIDI_TRACK = 8;

/** t5 "Audio 2": one unwarped session clip in s0, s1-s7 and the arrangement free. */
export const AUDIO_TRACK = 5;

/** t6 "FX Bus": an audio track, for effects. */
export const FX_BUS_TRACK = 6;

/** t7 "Racks": nested instrument racks for deep device paths. No clips. */
export const RACKS_TRACK = 7;

export const PARENT_TRACK = 9;

/** t10 "Child": a MIDI track, the only one inside the t9 "Parent" group. */
export const CHILD_TRACK = 10;

/** t11 "PPAL": the Producer Pal device, and nothing else. */
export const PPAL_TRACK = 11;

const __dirname = dirname(fileURLToPath(import.meta.url));

export const SAMPLE_FILE = resolve(
  __dirname,
  "../live-sets/samples/sample.aiff",
);

export const KICK_FILE = resolve(
  __dirname,
  "../live-sets/samples/drums/kick.aiff",
);

/** One bar of 4/4 at 108 BPM, the test Set's tempo. SAMPLE_FILE is shorter. */
export const DRUM_LOOP_FILE = resolve(
  __dirname,
  "../live-sets/samples/drum-loop-1bar.wav",
);

/** {@link DRUM_LOOP_FILE} as FLAC: the same samples. */
export const DRUM_LOOP_FLAC_FILE = resolve(
  __dirname,
  "../live-sets/samples/drum-loop-1bar.flac",
);

// Live reports a Windows path with forward slashes, while the paths above are
// native, so tools are fed backslashes there. Compare read-backs with these.
export const SAMPLE_FILE_REPORTED = reportedPath(SAMPLE_FILE);
export const KICK_FILE_REPORTED = reportedPath(KICK_FILE);
export const DRUM_LOOP_FILE_REPORTED = reportedPath(DRUM_LOOP_FILE);

/** Eight bars of 4/4 at 96 BPM, for multi-bar regions in arrangement-sections. */
export const DRUM_LOOP_8BAR_FILE = resolve(
  __dirname,
  "../live-sets/samples/drum-loop-8bar.wav",
);

// A suite for a Live 13 feature skips itself with
// `describe.skipIf(!LIVE_13_OR_NEWER)`, since Live 12 can't open the Sets it needs.

const LIVE_VERSION = liveAppVersion(ABLETON_APP);

if (LIVE_VERSION == null) {
  process.stderr.write(
    `Could not read the Live version from ABLETON_APP (${ABLETON_APP}), so Live 13 suites are skipped and the tests expect Live 12.4 or newer.\n`,
  );
}

/** False when the Live is Live 12 or can't be read, so Live 13 suites skip. */
export const LIVE_13_OR_NEWER = Number.parseInt(LIVE_VERSION ?? "0") >= 13;

/**
 * Live 12.3, the oldest supported. Tests of what it lacks skip on it, and
 * `paramName` (device/helpers) gives the param names it uses. False when the
 * version can't be read.
 */
export const LIVE_12_3 = /^12\.3(?:\.|$)/.test(LIVE_VERSION ?? "");

/**
 * A native file path in the spelling Live reports it back in.
 * @param path - A native file path
 * @returns The path as Live reports it
 */
function reportedPath(path: string): string {
  return process.platform === "win32" ? path.replaceAll("\\", "/") : path;
}
