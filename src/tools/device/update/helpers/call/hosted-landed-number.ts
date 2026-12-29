// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

// Whether a number sent to a hosted plug-in's param shows as that number, which
// its entry reports.

import {
  type ParsedLabel,
  parseLabel,
} from "#src/tools/shared/device/helpers/params/param-label-parsing.ts";
import { differsAtPublishedResolution } from "#src/tools/shared/helpers/read-back-comparison.ts";

/**
 * Whether the plug-in shows another number than the one sent.
 * @param asked - What was sent, trimmed
 * @param shown - What the plug-in shows
 * @param scale - What the wrapper multiplied a bare number by (kHz, s, µs, min)
 * @returns True when it landed on a different number
 */
export function landedElsewhere(
  asked: string,
  shown: string,
  scale = 1,
): boolean {
  return isBareNumber(asked)
    ? bareMoved(scaled(Number(asked), scale), shown)
    : unitMoved(asked, shown);
}

/**
 * @param text - A written value, trimmed
 * @returns Whether it is a number with no unit
 */
export function isBareNumber(text: string): boolean {
  return text !== "" && Number.isFinite(Number(text));
}

// --- Helpers below main exports ---

/**
 * @param requested - The bare number asked for, in the unit compared in
 * @param shown - What the plug-in shows
 * @returns Whether it shows another number, or none
 */
function bareMoved(requested: number, shown: string): boolean {
  return differsAtPublishedResolution(
    requested,
    shownMs(shown) ?? parseLabel(shown).value,
  );
}

/**
 * Multiply as the wrapper does, so equal times compare equal: 57 µs is 0.057
 * ms, where 57 * 0.001 is a hair off.
 * @param value - The number
 * @param scale - What to multiply it by
 * @returns The scaled number
 */
function scaled(value: number, scale: number): number {
  return scale < 1 ? value / Math.round(1 / scale) : value * scale;
}

/**
 * The time a display in µs or min shows, which parseLabel doesn't read. As the
 * wrapper reads it: a sign counts, and words after the unit don't.
 * @param shown - What the plug-in shows
 * @returns The time in ms, or null for any other display
 */
function shownMs(shown: string): number | null {
  const time =
    /^\s*([-+]?(?:\d+\.?\d*|\.\d+))\s*(?:([\u00B5\u03BCu]s)|mins?|minutes?)(?!\S)/i.exec(
      shown,
    );

  return time == null
    ? null
    : scaled(Number(time[1]), time[2] == null ? 60_000 : 0.001);
}

/**
 * Whether a number sent with a unit shows as another number. Text, a unit
 * parseLabel doesn't know, a display in another unit or with no number can't
 * be compared, so they count as landed: a false detail is worse than none.
 * @param asked - What was sent, unit and all ("99999 Hz")
 * @param shown - What the plug-in shows ("30000 Hz", "3.00 kHz")
 * @returns Whether it landed on a different number
 */
function unitMoved(asked: string, shown: string): boolean {
  const sent = parseLabel(asked);
  const read = parseLabel(shown);
  const step = displayStep(shown);

  if (
    sent.unit == null ||
    sent.unit !== read.unit ||
    sent.unit === "pan" ||
    typeof sent.value !== "number" ||
    typeof read.value !== "number" ||
    typeof step !== "number"
  ) {
    return false;
  }

  const landedAt = read.value;
  // Within half the display's last digit (plus float noise) shows as what
  // landed: "3.00 kHz" is anything from 2995 to 3005 Hz.
  const half = step / 2 + step * 1e-9;
  const asShown = (value: number): number =>
    Math.abs(value - landedAt) <= half ? landedAt : value;

  return differsAtPublishedResolution(sent.value, landedAt, asShown);
}

/**
 * The display's last digit, in the unit compared in: 10 for "3.00 kHz", 0.1
 * for "-6.0 dB".
 * @param shown - What the plug-in shows
 * @returns The step, or null for a display that doesn't start with a number
 */
function displayStep(shown: string): ParsedLabel["value"] {
  const number = /^[+-]?\d+(?:\.(\d+))?/.exec(shown);

  if (number == null) {
    return null;
  }

  const decimals = number[1]?.length ?? 0;
  const digit = decimals === 0 ? "1" : `0.${"1".padStart(decimals, "0")}`;

  return parseLabel(digit + shown.slice(number[0].length)).value;
}
