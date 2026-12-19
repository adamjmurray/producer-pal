// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { DEVICE_CLASS } from "#src/tools/constants.ts";
import {
  probeSimplerSample,
  setSimplerGain,
  setSimplerSample,
} from "#src/tools/shared/device/simpler-sample.ts";
import { liveGainToDb } from "#src/tools/shared/helpers/gain-conversion.ts";
import {
  NOTE_PITCH_BEND_RANGE_MAX,
  PITCH_BEND_RANGE_MAX,
} from "#src/tools/shared/remote-script/simpler-settings/simpler-settings-contract.ts";
import {
  enumParam,
  readBoolProp,
  writeBoolProp,
  writeIntFromSet,
} from "../../specialized-param-access.ts";
import {
  type ActionOutcome,
  type PseudoParamWrite,
  type SpecializedDeviceSpec,
} from "../../specialized-device-types.ts";
import {
  simplerSlicingActions,
  simplerSlicingParams,
} from "./simpler-slicing.ts";

// Simpler (SimplerDevice, class_name "OriginalSimpler"). See
// dev/live-api/specialized-devices/instruments/simpler.md.
//
// `sample` (file path) and `gainDb` are normal writable pseudo-params: set them
// via `params` {name, value} entries, read them back in `parameters` for
// `include: ["params"]`. The focused `include: ["sample"]` read surfaces just
// the sample file path as a flat top-level field (see device-reader.ts).

const PLAYBACK_MODES = ["classic", "one-shot", "slicing"] as const;

const SLICING_PLAYBACK_MODES = ["mono", "poly", "thru"] as const;

// Discrete voice counts Simpler accepts; in-between values silently revert.
const VOICES = [1, 2, 3, 4, 5, 6, 7, 8, 10, 12, 14, 16, 20, 24, 32] as const;

/**
 * Read the loaded sample's file path (undefined unless a single sample is
 * loaded).
 * @param device - LiveAPI device object
 * @returns The sample file path, or undefined
 */
function readSamplePath(device: LiveAPI): string | undefined {
  const probe = probeSimplerSample(device, DEVICE_CLASS.SIMPLER);

  return probe.kind === "single" ? probe.path : undefined;
}

/**
 * Read the loaded sample's gain in dB (undefined unless a single sample is
 * loaded). Mirrors the linear→dB mapping used everywhere else.
 * @param device - LiveAPI device object
 * @returns Gain in dB, or undefined
 */
function readSimplerGain(device: LiveAPI): number | undefined {
  const probe = probeSimplerSample(device, DEVICE_CLASS.SIMPLER);

  return probe.kind === "single" && probe.gain != null
    ? liveGainToDb(probe.gain)
    : undefined;
}

/**
 * Read the `voices` count (undefined when the device reports a non-number).
 * @param device - LiveAPI device object
 * @returns The voice count, or undefined
 */
function readVoices(device: LiveAPI): number | undefined {
  const value = device.getProperty("voices");

  return typeof value === "number" ? value : undefined;
}

/**
 * Estimate playback length in beats (only when a sample is loaded —
 * guess_playback_length returns garbage otherwise).
 * @param device - LiveAPI device object
 * @returns Estimated playback length in beats, or undefined when no sample
 */
function readEstimatedPlaybackLength(device: LiveAPI): number | undefined {
  if (readSamplePath(device) == null) {
    return undefined;
  }

  return device.call("guess_playback_length") as number;
}

/**
 * Run a no-argument destructive action on the loaded sample.
 * @param method - Live API method name
 * @returns An ActionHandler that calls the method
 */
function sampleAction(method: string) {
  return (device: LiveAPI): ActionOutcome => {
    device.call(method);

    return null;
  };
}

/**
 * Why a `sample` write left the sample that was already loaded. Live takes
 * `replace_sample` for a path naming no loadable file, loads nothing and
 * reports success, so a read-back that never moved is the only sign it failed.
 * A path that reads back as itself landed, even where it was already loaded.
 * @param write - The requested path, and the path before and after the write
 * @returns The reason the sample never loaded, or undefined when it did
 */
function sampleWriteFailed(write: PseudoParamWrite): string | undefined {
  const { before, after } = write;

  if (after !== before || samePath(after, write.requested)) {
    return undefined;
  }

  return `not loaded — check the path; "${String(before)}" is still there`;
}

/**
 * Whether Live's read-back is the path the call asked for.
 * @param readBack - The path Live reports
 * @param requested - The path the call asked for
 * @returns True when both name the same file
 */
function samePath(readBack: unknown, requested: string | number): boolean {
  return (
    readBack === requested ||
    (typeof requested === "string" && readBack === reportedPath(requested))
  );
}

/**
 * A path as `file_path` reads it back after Live loads the file. Live resolves
 * "." and ".." in a Windows path, and keeps the case it was sent. A drive path
 * comes back with forward slashes, a share as `\\server\share\…`.
 * @param path - The path the call asked for
 * @returns The path `file_path` reads back
 */
function reportedPath(path: string): string {
  const [, drive, server, rest] =
    /^(?:([a-z]:)|[\\/]{2}([^\\/]+))[\\/](.*[^\\/])$/i.exec(path) ?? [];

  if (rest == null) {
    return path;
  }

  const folders: string[] = [];
  const rootFolders = drive == null ? 1 : 0; // the share's own name

  for (const folder of rest.split(/[\\/]+/)) {
    if (folder === "..") {
      // Live can't load a path that climbs above its root.
      if (folders.length <= rootFolders) {
        return path;
      }

      folders.pop();
    } else if (folder !== "" && folder !== ".") {
      folders.push(folder);
    }
  }

  return drive == null
    ? [`\\\\${server}`, ...folders].join("\\")
    : [drive, ...folders].join("/");
}

// Max can't reach the pitch bend ranges: ppal-update-device writes them through
// the remote script and ppal-read-device lists them, so the sync dispatch here
// never reads one and refuses a write that gets this far (create-device, or a
// pad's `pC1/pitchBendRange`).
const PITCH_BEND_ELSEWHERE =
  "can only be set with ppal-update-device on the Simpler's own path, and needs the Producer Pal remote script";

export const simplerSpec: SpecializedDeviceSpec = {
  displayNames: [DEVICE_CLASS.SIMPLER],
  params: [
    {
      name: "sample",
      read: readSamplePath,
      write: (device, value) => setSimplerSample(device, String(value)),
      writeFailed: sampleWriteFailed,
    },
    {
      name: "gainDb",
      read: readSimplerGain,
      write: (device, value) => setSimplerGain(device, Number(value)),
    },
    enumParam("playbackMode", "playback_mode", PLAYBACK_MODES),
    enumParam(
      "slicingPlaybackMode",
      "slicing_playback_mode",
      SLICING_PLAYBACK_MODES,
    ),
    ...simplerSlicingParams(),
    {
      name: "retrigger",
      read: (device) => readBoolProp(device, "retrigger"),
      write: (device, value) =>
        writeBoolProp(device, "retrigger", value, "retrigger"),
    },
    {
      name: "voices",
      options: VOICES,
      read: readVoices,
      write: (device, value) =>
        writeIntFromSet(device, "voices", value, VOICES, "voices"),
    },
    {
      name: "pitchBendRange",
      options: `0-${PITCH_BEND_RANGE_MAX}`,
      read: () => undefined,
      write: () => PITCH_BEND_ELSEWHERE,
    },
    {
      name: "notePitchBendRange",
      options: `0-${NOTE_PITCH_BEND_RANGE_MAX}`,
      read: () => undefined,
      write: () => PITCH_BEND_ELSEWHERE,
    },
    // Read-only state.
    {
      name: "multiSampleMode",
      read: (device) => readBoolProp(device, "multi_sample_mode"),
    },
    {
      name: "estimatedPlaybackLength",
      read: readEstimatedPlaybackLength,
    },
  ],
  actions: {
    // Destructive sample edits. Warp/crop operate on the active region
    // (S Start .. S Start + S Length), not the whole sample.
    reverse: {
      handler: sampleAction("reverse"),
      signature: "reverse",
      description: "Reverse the active sample region",
    },
    crop: {
      handler: sampleAction("crop"),
      signature: "crop",
      description: "Crop the sample to the active region",
    },
    warpDouble: {
      handler: sampleAction("warp_double"),
      signature: "warpDouble",
      description: "Double the warp tempo (Sample tab ✻2)",
    },
    warpHalf: {
      handler: sampleAction("warp_half"),
      signature: "warpHalf",
      description: "Halve the warp tempo (Sample tab ÷2)",
    },
    warpAs: {
      handler: (device, args) => {
        const beats = Number(args[0]);

        if (!Number.isFinite(beats)) {
          return "requires a numeric beats argument";
        }

        device.call("warp_as", beats);

        return null;
      },
      signature: "warpAs(beats)",
      description: "Warp the active region to span the given number of beats",
    },
    ...simplerSlicingActions(),
  },
};
