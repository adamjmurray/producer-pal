// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import {
  type ClockedListener,
  type FiledBar,
} from "./listener-clock-test-helpers.ts";

/** Each bar, or beat, at its own level: loud ones next to quiet ones. */
const LEVELS = [0.5, 0.01, 0.8, 0.002, 0.1];

/**
 * @param index - Of a bar, or beat
 * @returns The level it has
 */
export const levelOf = (index: number): number =>
  LEVELS[((index % LEVELS.length) + LEVELS.length) % LEVELS.length] as number;

/**
 * @param length - Beats at each level
 * @returns The level at a position in beats
 */
export const levelBy =
  (length: number) =>
  (beats: number): number =>
    levelOf(Math.floor(beats / length + 1e-7));

/** 4/4 at 120 BPM, each bar at its own level. */
export const SONG = {
  numerator: 4,
  denominator: 4,
  tempo: 120,
  rate: 44_100,
  blockMs: 11.6,
  lagMs: 25,
  level: levelBy(4),
};

/**
 * @param filed - What a bar heard
 * @param level - The one level it should have throughout, with nothing from a
 *   neighbour, however short
 * @returns What is wrong with it, or null
 */
export function wrongLevel(
  filed: FiledBar | undefined,
  level: number,
): string | null {
  if (filed == null) {
    return "not filed";
  }

  // The few samples left out at a line, and before a start, are zeros.
  const share = filed.power / level ** 2;
  const sliced = filed.slices.length * 0.1;

  if (Math.abs(filed.peak - level) > 1e-5 || share < 0.98 || share > 1.0001) {
    return `bar ${filed.bar + 1}: peak ${filed.peak}, power x${share}, level ${level}`;
  }

  if (filed.slices.some(([power, peak]) => !near(power, peak, level))) {
    return `bar ${filed.bar + 1}: a slice at another level`;
  }

  // Slices of 75 to 150 ms, or one a piece where a beat is shorter.
  return sliced > filed.seconds / 1.6 && sliced < filed.seconds * 2.5
    ? null
    : `bar ${filed.bar + 1}: ${filed.slices.length} slices in ${filed.seconds} s`;
}

// A slice at a start holds up to a vector of the silence before it.
function near(power: number, peak: number, level: number): boolean {
  const share = power / level ** 2;

  return Math.abs(peak - level) < 1e-5 && share > 0.95 && share < 1.0001;
}

/**
 * @param listener - The listener
 * @param bar - The bar, 1-based
 * @returns What it filed for the bar
 */
export function barOf(
  listener: ClockedListener,
  bar: number,
): FiledBar | undefined {
  return listener.filed().find((filed) => filed.bar === bar - 1);
}
