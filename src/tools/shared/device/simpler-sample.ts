// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { isAbsolutePath } from "#src/tools/shared/remote-script/absolute-path.ts";
import { DEVICE_CLASS } from "#src/tools/constants.ts";
import {
  isSampleFilePath,
  samplePathRefusal,
} from "#src/tools/shared/device/helpers/params/sample-path.ts";
import { dbToLiveGain } from "#src/tools/shared/helpers/gain-conversion.ts";
import { liveVersionAtLeast } from "#src/tools/shared/helpers/live-api-values.ts";

/**
 * Result of probing a device for its Simpler sample state. Callers branch on
 * `kind` to decide what to surface (the `sample`/`gainDb` pseudo-params, the
 * read-only `multiSampleMode` param, or nothing).
 */
export type SimplerSampleProbe =
  | { kind: "not-simpler" }
  | { kind: "multisample" }
  | { kind: "empty" }
  | { kind: "single"; path: string; gain: number | undefined };

/**
 * Inspect a device's Simpler sample state. Single source of truth for
 * the Simpler + multi_sample_mode + getChildren("sample") + file_path
 * probe — read-side callers should branch on the returned `kind`
 * rather than re-implementing the property reads.
 *
 * @param device - LiveAPI device object
 * @param className - Device's class_display_name (passed in to avoid a
 *   redundant property fetch when the caller already has it)
 * @returns Probe result; `kind: "single"` carries path + gain when
 *   the first child sample exposes a file_path; `kind: "empty"` when
 *   Simpler is in single-sample mode but no sample is loaded.
 */
export function probeSimplerSample(
  device: LiveAPI,
  className: string,
): SimplerSampleProbe {
  if (className !== DEVICE_CLASS.SIMPLER) {
    return { kind: "not-simpler" };
  }

  if (!isSingleSampleSimpler(device, className)) {
    return { kind: "multisample" };
  }

  const samples = device.getChildren("sample");
  const firstSample = samples[0];

  if (!firstSample) {
    return { kind: "empty" };
  }

  const path = loadedFilePath(firstSample);

  if (path == null) {
    return { kind: "empty" };
  }

  const gain = firstSample.getProperty("gain") as number | undefined;

  return { kind: "single", path, gain };
}

/**
 * Replace the sample on a Simpler device. Refuses a non-Simpler device and a
 * Simpler in multi-sample mode.
 * @param device - LiveAPI device object
 * @param filePath - Absolute file path to load
 * @returns Why the write was refused, or null when the sample was loaded
 */
export function setSimplerSample(
  device: LiveAPI,
  filePath: string,
): string | null {
  const trimmed = filePath.trim();

  if (trimmed.length === 0) {
    return `'sample' requires a non-empty file path`;
  }

  if (!isAbsolutePath(trimmed)) {
    return `'sample' must be an absolute file path (got "${trimmed}")`;
  }

  const refusal = samplePathRefusal(trimmed);

  if (refusal != null) {
    return refusal;
  }

  const unwritable = unwritableSimplerReason(device, "sample");

  if (unwritable != null) {
    return unwritable;
  }

  if (!liveVersionAtLeast(REPLACE_SAMPLE_MIN_VERSION)) {
    return `'sample' requires Live ${REPLACE_SAMPLE_MIN_VERSION} or later`;
  }

  device.call("replace_sample", trimmed);

  return null;
}

/**
 * Set the gain (in dB) of the loaded sample on a Simpler device. Refuses a
 * non-Simpler device, multi-sample mode, no loaded sample, or a non-numeric
 * value. The dB→linear mapping mirrors the read side (`liveGainToDb`).
 * @param device - LiveAPI device object
 * @param dB - Gain in decibels
 * @returns Why the write was refused, or null when the gain was written
 */
export function setSimplerGain(device: LiveAPI, dB: number): string | null {
  if (!Number.isFinite(dB)) {
    return `'gainDb' must be a number (got "${dB}")`;
  }

  const unwritable = unwritableSimplerReason(device, "gainDb");

  if (unwritable != null) {
    return unwritable;
  }

  const sample = device.getChildAt("sample", 0);

  if (sample == null || loadedFilePath(sample) == null) {
    return `'gainDb' requires a loaded sample`;
  }

  sample.set("gain", dbToLiveGain(dB));

  return null;
}

/**
 * Whether a device takes a single-sample write: a Simpler, not in multi-sample
 * mode. Two property reads and no child objects — the cheap check for a caller
 * that only needs yes/no, where probeSimplerSample would build a sample object
 * per device just to say which flavor of yes.
 * @param device - LiveAPI device object
 * @param className - The device's class_display_name (passed in to avoid a
 *   redundant property fetch when the caller already has it)
 * @returns True when the device is a Simpler in single-sample mode
 */
export function isSingleSampleSimpler(
  device: LiveAPI,
  className: string,
): boolean {
  return (
    className === DEVICE_CLASS.SIMPLER &&
    !((device.getProperty("multi_sample_mode") as number) > 0)
  );
}

/**
 * The file a Simpler's sample child holds.
 * @param sample - The Sample object
 * @returns Its path, or undefined when no file is loaded
 */
function loadedFilePath(sample: LiveAPI): string | undefined {
  const path = sample.getProperty("file_path") as string | null | undefined;

  return path != null && isSampleFilePath(path) ? path : undefined;
}

/** Simpler's `replace_sample` function was added in Live 12.4. */
const REPLACE_SAMPLE_MIN_VERSION = "12.4";

/**
 * Guard a Simpler single-sample write.
 * @param device - LiveAPI device object
 * @param param - Pseudo-param name for the reason text (e.g. "sample", "gainDb")
 * @returns Why the device won't take the write, or null when it will
 */
function unwritableSimplerReason(
  device: LiveAPI,
  param: string,
): string | null {
  const displayName = device.getProperty("class_display_name") as string;

  if (displayName !== DEVICE_CLASS.SIMPLER) {
    return `'${param}' only applies to Simpler devices (got ${displayName})`;
  }

  if ((device.getProperty("multi_sample_mode") as number) > 0) {
    return `'${param}' is not supported on Simpler in multi-sample mode`;
  }

  return null;
}
