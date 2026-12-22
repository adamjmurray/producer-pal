// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { isValidNoteName, noteNameToMidi } from "#src/shared/pitch.ts";
import {
  negativeInfinityText,
  resolveEnumIndex,
  strForValue,
} from "#src/tools/shared/device/helpers/params/param-label-parsing.ts";
import {
  extractMaxPanValue,
  isDivisionParam,
  isPanLabel,
  normalizeDivisionLabel,
  normalizePan,
  trimmedParamName,
} from "#src/tools/shared/device/helpers/param-reading.ts";
import {
  clampedToRangeDetail,
  isDisplayCollapsed,
  readNumericRange,
  sentinelRawValue,
} from "#src/tools/shared/device/helpers/params/param-numeric-range.ts";
import {
  PARAM_DISABLED_REASON,
  isParamEnabled,
} from "#src/tools/shared/device/helpers/param-writing.ts";
import { lowestRawValue, numericRawValue } from "./param-numeric-write.ts";
import {
  type ParamWriteOutcome,
  type RawParamValue,
  writeParam,
} from "./param-write-verification.ts";

/**
 * Set a parameter value with type-appropriate handling. Every way the value can
 * fail to land comes back as the reason for it, which the caller reports in the
 * param's own entry — no warning, since the entry carries it.
 * @param param - Parameter to set
 * @param inputValue - Value to set
 * @param writtenText - The value as the caller wrote it, unit and all
 * @param deviceName - The device's class_display_name
 * @returns The param the write landed on, or why it landed nowhere
 */
export function setParamValue(
  param: LiveAPI,
  inputValue: string | number,
  writtenText: string,
  deviceName: string | undefined,
): ParamWriteOutcome {
  if (!isParamEnabled(param)) {
    return { reason: PARAM_DISABLED_REASON };
  }

  const found = rawValueForParam(param, inputValue, writtenText, deviceName);

  return "reason" in found ? found : writeParam(param, found.raw, found.report);
}

/**
 * Work out the raw value a written value stands for on a param, in whichever
 * way the param displays: an option, a note, a pan position, a division, or a
 * number in its display units. Reads only; nothing is written.
 * @param param - The parameter
 * @param inputValue - The value, as a number when it reads as one
 * @param writtenText - The value as the caller wrote it, unit and all
 * @param deviceName - The device's class_display_name
 * @returns The raw value and what a write should report, or why there is none
 */
export function rawValueForParam(
  param: LiveAPI,
  inputValue: string | number,
  writtenText: string,
  deviceName: string | undefined,
): RawParamValue {
  // Only a bare number can be compared with what the param reads back. A unit,
  // a note name, an enum label or a division is a spelling of the value, not
  // the same number, so those always report what landed.
  const requested = Number.isFinite(Number(writtenText))
    ? Number(writtenText)
    : undefined;
  const isQuantized = (param.getProperty("is_quantized") as number) > 0;

  // 1. Enum - quantized param. Quantized params are discrete enums with no
  // continuous range to search, so numeric input is always a label lookup: a
  // numeric label (e.g. "4" on a "1"/"2"/"4"/"8" selector) must not fall into
  // the numeric binary-search branch, which writes a garbage raw value
  // (2.9999… instead of index 2).
  if (isQuantized) {
    const valueItems = param.getPropertyList("value_items") as (
      | string
      | number
    )[];
    const index = resolveEnumIndex(valueItems, inputValue, writtenText);

    if (index === -1) {
      return {
        reason: `"${writtenText}" is not valid. Options: ${valueItems.join(", ")}`,
      };
    }

    return { raw: index };
  }

  // 2. No display range to convert from, so take the raw value read-device
  // reports for it.
  const rawMin = param.getProperty("min") as number;
  const rawMax = param.getProperty("max") as number;
  const minLabel = strForValue(param, rawMin);
  const maxLabel = strForValue(param, rawMax);

  if (isDisplayCollapsed(rawMin, rawMax, minLabel, maxLabel)) {
    return rawValueInRange(requested, rawMin, rawMax, writtenText);
  }

  // 3. Note - string matching note pattern (e.g., "C4", "F#-1")
  if (typeof inputValue === "string" && isValidNoteName(inputValue)) {
    const midi = noteNameToMidi(inputValue);

    if (midi == null) {
      return { reason: `invalid note name "${inputValue}"` };
    }

    return { raw: midi };
  }

  // 4. Pan - detect via current label, convert -1/1 to internal range
  const currentValue = param.getProperty("value") as number;
  const currentLabel = strForValue(param, currentValue);

  if (isPanLabel(currentLabel)) {
    return panRawValue(param, inputValue, requested, writtenText);
  }

  // 5. Division params - string input matching fraction format (e.g., "1/8")
  if (isDivisionParam(currentLabel, minLabel, maxLabel)) {
    const rawValue = findDivisionRawValue(param, inputValue);

    if (rawValue == null) {
      return { reason: `"${inputValue}" is not a valid division option` };
    }

    return { raw: rawValue };
  }

  // 6. Numeric - convert display value to raw value. A param with no numeric
  // range at all (a note-name or word-list display) has nothing to convert, so
  // the input goes to Live as a raw value the way it always has.
  const range = readNumericRange(param, rawMin, rawMax, minLabel, maxLabel);

  // "-inf" is no number on the display: it means the lowest one, whether the
  // param shows "-inf dB" there (read as -70) or a number like -100. Its unit
  // is checked in the spelling parseLabel knows ("-∞ dB" is "-inf dB").
  const infinity = range == null ? null : negativeInfinityText(writtenText);

  if (range != null && infinity != null) {
    return lowestRawValue({
      param,
      inputValue: 0,
      requested,
      range,
      currentLabel,
      minLabel,
      maxLabel,
      writtenText: infinity,
      deviceName,
      paramName: trimmedParamName(param),
    });
  }

  if (typeof inputValue === "number") {
    return numericRawValue({
      param,
      inputValue,
      requested,
      range,
      currentLabel,
      minLabel,
      maxLabel,
      writtenText,
      deviceName,
      paramName: trimmedParamName(param),
    });
  }

  // 7. The word at one end of a numeric range — Glue Compressor's Release
  // reads "A" (Auto) at its top. The search trims that end off, so naming the
  // label is the only way left to reach it.
  const sentinelRaw = range && sentinelRawValue(range, inputValue);

  if (sentinelRaw != null) {
    return { raw: sentinelRaw };
  }

  // 8. Uninterpretable string — Live silently rejects string writes to numeric
  // params, so say so rather than pretending the update succeeded.
  return {
    reason: `could not interpret "${String(inputValue)}" as a value — expected a number (a unit suffix like Hz/kHz/ms/s/dB/% is optional)`,
  };
}

/**
 * The raw value for a param whose display gives nothing to convert from. The
 * range it displays can't be read, so a value past the raw one is refused, not
 * clamped: 30 here most likely means 30 % on the plug-in's display, not "as
 * high as it goes".
 * @param requested - The value asked for, when the call wrote a bare number
 * @param rawMin - Raw minimum value
 * @param rawMax - Raw maximum value
 * @param writtenText - The value as the caller wrote it, unit and all
 * @returns The raw value, or why there is none
 */
function rawValueInRange(
  requested: number | undefined,
  rawMin: number,
  rawMax: number,
  writtenText: string,
): RawParamValue {
  if (requested == null || requested < rawMin || requested > rawMax) {
    return {
      reason: `has no readable display range, so it takes a plain number from ${rawMin} to ${rawMax} — "${writtenText}" was not written`,
    };
  }

  return { raw: requested, report: { requested, verifyRaw: true } };
}

/**
 * A pan parameter's raw value, converting the -1..1 scale read-device reports (or a
 * directional label like "50L") into the parameter's own raw range.
 * @param param - Parameter to set
 * @param inputValue - Value to set
 * @param requested - The value asked for, when the call wrote a bare number
 * @param writtenText - The value as the caller wrote it
 * @returns The raw value, or why there is none
 */
function panRawValue(
  param: LiveAPI,
  inputValue: string | number,
  requested: number | undefined,
  writtenText: string,
): RawParamValue {
  const min = param.getProperty("min") as number;
  const max = param.getProperty("max") as number;

  // Input is the -1..1 number read-device reports, OR a directional display
  // label ("50L"/"50R") the LLM may echo from Live's UI. Parse the label back
  // to -1..1 via the param's own display max; reject other strings instead of
  // writing NaN. ("C" already arrives as the number 0.)
  let numValue: number;

  if (typeof inputValue === "string") {
    if (!isPanLabel(inputValue)) {
      return {
        reason: `"${inputValue}" is not a valid pan value (use -1 to 1, or "50L"/"50R"/"C")`,
      };
    }

    const maxPanValue =
      extractMaxPanValue(strForValue(param, max)) ||
      extractMaxPanValue(strForValue(param, min)) ||
      50;

    numValue = normalizePan(inputValue, maxPanValue);
  } else {
    numValue = inputValue;
  }

  // Live ignores a value past the range, so keep to it and say so.
  const clamped = Math.min(Math.max(numValue, -1), 1);
  const changed =
    clamped === numValue
      ? undefined
      : clampedToRangeDetail(
          { from: strForValue(param, min), to: strForValue(param, max) },
          writtenText,
        );

  // Convert -1 to 1 → internal range
  return {
    raw: ((clamped + 1) / 2) * (max - min) + min,
    report: { requested, ...(changed != null && { changed }) },
  };
}

/**
 * Find the raw value for a division parameter by matching input to str_for_value
 * @param param - LiveAPI parameter object
 * @param inputValue - Target value (e.g., "1/8" or "1")
 * @returns Raw value or null if not found
 */
function findDivisionRawValue(
  param: LiveAPI,
  inputValue: string | number,
): number | null {
  const min = param.getProperty("min") as number;
  const max = param.getProperty("max") as number;
  const minInt = Math.ceil(Math.min(min, max));
  const maxInt = Math.floor(Math.max(min, max));
  const wantedLabel =
    typeof inputValue === "number" ? String(inputValue) : inputValue;

  const target = normalizeDivisionLabel(wantedLabel);

  for (let i = minInt; i <= maxInt; i++) {
    if (normalizeDivisionLabel(strForValue(param, i)) === target) {
      return i;
    }
  }

  return null;
}
