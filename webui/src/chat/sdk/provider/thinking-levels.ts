// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { type ThinkingEffort } from "#webui/chat/sdk/provider/thinking-effort";

/** A level the chat UI can set, weakest first. "auto" (Default) isn't one. */
export type ThinkingScaleEffort = Exclude<ThinkingEffort, "auto">;

export const THINKING_SCALE: readonly ThinkingScaleEffort[] = [
  "off",
  "minimal",
  "low",
  "medium",
  "high",
  "xhigh",
  "max",
];

/**
 * What a custom server takes. A setting outside this list is Default, not the
 * nearest level. The menu shows it that way by this array's identity; what is
 * sent is decided from the provider (buildProviderOptions), not from it.
 */
export const CUSTOM_THINKING: readonly ThinkingScaleEffort[] = [
  "low",
  "medium",
  "high",
];

export const DEFAULT_THINKING = "Default";

// The stored setting is the label. Default, Max and Off predate the rest, so
// saved settings and presets keep working.
const LABELS: Record<ThinkingScaleEffort, string> = {
  off: "Off",
  minimal: "Minimal",
  low: "Low",
  medium: "Medium",
  high: "High",
  xhigh: "Extra high",
  max: "Max",
};

/** Every thinking setting the UI can store, in menu order. */
export const THINKING_LEVELS: readonly string[] = [
  DEFAULT_THINKING,
  ...THINKING_SCALE.map((effort) => LABELS[effort]),
];

/**
 * @param label - A stored thinking setting
 * @returns Its effort; anything unrecognized is Default ("auto")
 */
export function toThinkingEffort(label: string): ThinkingEffort {
  return THINKING_SCALE.find((effort) => LABELS[effort] === label) ?? "auto";
}

/**
 * Fit a level to what a model accepts. Off and Max fall to the model's
 * weakest and strongest levels; anything else to the nearest, rounding up.
 * Only Off may turn thinking off: with no other level to fall to, the rest
 * get "auto", which sends none. Custom's list is exact (display only).
 * @param effort - The level asked for
 * @param supported - The model's levels, weakest first
 * @returns A level the model accepts, or "auto"
 */
export function fitThinkingEffort(
  effort: ThinkingEffort,
  supported: readonly ThinkingScaleEffort[],
): ThinkingEffort {
  if (effort === "auto" || supported.includes(effort)) {
    return effort;
  }

  if (supported === CUSTOM_THINKING) {
    return "auto";
  }

  const candidates = supported.filter((level) => level !== "off");

  if (candidates.length === 0) {
    return "auto";
  }

  const rank = THINKING_SCALE.indexOf(effort);
  let best = candidates[0] as ThinkingScaleEffort;

  for (const candidate of candidates) {
    const distance = Math.abs(THINKING_SCALE.indexOf(candidate) - rank);
    const bestDistance = Math.abs(THINKING_SCALE.indexOf(best) - rank);

    if (distance <= bestDistance) {
      best = candidate;
    }
  }

  return best;
}

/**
 * The setting a model actually runs: the stored one fitted to its levels.
 * @param label - The stored thinking setting
 * @param levels - The model's levels, weakest first
 * @returns The label to show as selected
 */
export function fittedThinkingLabel(
  label: string,
  levels: readonly ThinkingScaleEffort[],
): string {
  const effort = fitThinkingEffort(toThinkingEffort(label), levels);

  return effort === "auto" ? DEFAULT_THINKING : LABELS[effort];
}

/**
 * @param levels - A model's levels, weakest first
 * @returns The settings to offer: Default, then each level
 */
export function thinkingOptions(
  levels: readonly ThinkingScaleEffort[],
): string[] {
  return [DEFAULT_THINKING, ...levels.map((level) => LABELS[level])];
}
