// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import {
  NO_NEGATIVE_INFINITY,
  unitForLabels,
} from "#src/tools/shared/device/helpers/params/param-label-parsing.ts";
import { type ParamNumericRange } from "#src/tools/shared/device/helpers/params/param-numeric-range.ts";
import { type ParamStep } from "#src/tools/shared/device/helpers/param-writing.ts";
import { recordedUnitFor } from "#src/tools/shared/device/known-param-units.ts";
import { findRawValueForDisplay } from "./param-display-search.ts";
import { displayValueForWrite } from "./param-unit-display-value.ts";
import { type RawParamValue } from "./param-write-verification.ts";

/** Everything the numeric write path needs about the param and the request. */
export interface NumericWrite {
  param: LiveAPI;
  inputValue: number;
  /** The value asked for, when the call wrote a bare number the read-back can
   * be compared with */
  requested: number | undefined;
  range: ParamNumericRange | null;
  currentLabel: string;
  minLabel: string;
  maxLabel: string;
  writtenText: string;
  deviceName: string | undefined;
  paramName: string;
}

/**
 * The raw value for a number on a param that displays a number line, converted
 * from the param's own display units. A param with no numeric range at all (a note-name
 * or word-list display) has nothing to convert, so the input goes to Live as a
 * raw value the way it always has.
 * @param write - The param, the requested value and the param's labels
 * @returns The raw value and what a write should report, or why there is none
 */
export function numericRawValue(write: NumericWrite): RawParamValue {
  const display = displayValueInUnits(write);

  if (!("value" in display)) {
    return display;
  }

  const target: ParamStep<number> =
    write.range == null
      ? { value: display.value }
      : findRawValueForDisplay(
          write.param,
          display.value,
          write.range,
          write.writtenText,
        );

  if (!("value" in target)) {
    return target;
  }

  return {
    raw: target.value,
    report: { changed: target.detail, requested: write.requested },
  };
}

/**
 * The raw value for "-inf": the raw end that displays lowest, taken straight
 * from the range. Don't search for its number: an end reading "-inf dB" parses
 * as -70, and a param whose display passes -70 dB on the way down would land
 * there instead. `inputValue` is ignored. When that end isn't shown as -inf
 * the entry says so, as a hosted plug-in's does.
 * @param write - The param and its labels, with `writtenText` as "-inf" or
 *   "-inf dB" so the unit is checked as for any value
 * @returns The raw value and what a write should report, or why there is none
 */
export function lowestRawValue(
  write: NumericWrite & { range: ParamNumericRange },
): RawParamValue {
  const display = displayValueInUnits(write);

  if (!("value" in display)) {
    return display;
  }

  const { raw, infinite } = lowestEnd(write.range);

  return {
    raw,
    report: {
      requested: write.requested,
      ...(!infinite && { changed: NO_NEGATIVE_INFINITY }),
    },
  };
}

/**
 * Check the written unit against the param's and put the number on the
 * param's display scale.
 * @param write - The param, the requested value and the param's labels
 * @returns The value in the param's display units, or why it was refused
 */
function displayValueInUnits(write: NumericWrite): ParamStep<number> {
  const { range } = write;
  // Name the range by its trimmed ends: a param with a word at one end
  // (Glue Compressor's Release tops out at "A") would otherwise be described
  // as running "from 0.1 to A".
  const ends = range ?? { minLabel: write.minLabel, maxLabel: write.maxLabel };
  const labelUnit = unitForLabels(
    write.currentLabel,
    ends.minLabel,
    ends.maxLabel,
  );

  return displayValueForWrite({
    writtenText: write.writtenText,
    inputValue: write.inputValue,
    labelUnit,
    known: recordedUnitFor(labelUnit, range, write.deviceName, write.paramName),
    minLabel: ends.minLabel,
    maxLabel: ends.maxLabel,
  });
}

/**
 * The raw end a param displays lowest at: one that reads -inf (a word end
 * trimmed off the numbers included), else the one with the lower number.
 * @param range - The param's numeric range
 * @returns That end's raw value, and whether it reads -inf
 */
function lowestEnd(range: ParamNumericRange): {
  raw: number;
  infinite: boolean;
} {
  const { sentinel } = range;

  if (sentinel != null && NEGATIVE_INFINITY_LABEL.test(sentinel.label)) {
    return { raw: sentinel.raw, infinite: true };
  }

  if (NEGATIVE_INFINITY_LABEL.test(range.minLabel)) {
    return { raw: range.rawMin, infinite: true };
  }

  if (NEGATIVE_INFINITY_LABEL.test(range.maxLabel)) {
    return { raw: range.rawMax, infinite: true };
  }

  return {
    raw: range.minValue <= range.maxValue ? range.rawMin : range.rawMax,
    infinite: false,
  };
}

const NEGATIVE_INFINITY_LABEL = /^\s*[-−]\s*(?:inf|∞)/i;
