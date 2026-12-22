// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { LIVE_12_3 } from "../../e2e-test-set.ts";

/** By device: a param's current name, and what Live 12.3 calls it. */
const NAMES_IN_LIVE_12_3: Record<string, Record<string, string>> = {
  "Auto Filter": {
    "Filter Slope": "Slope",
    "Filter Type": "Type",
    "LFO Mode": "LFO T Mode",
    "LFO Synced": "LFO Rate",
  },
  "Auto Pan-Tremolo": {
    "LFO 16th": "16th",
    "LFO Freq": "Frequency",
    "LFO Mode": "Time Mode",
    "LFO Synced": "Rate",
    "LFO Time": "Time",
  },
  Compressor: { Output: "Output Gain" },
  Drift: {
    "Cyc Env Mode": "Cyc Env Time Mode",
    "LFO Freq": "LFO Rate",
    "LFO Mode": "LFO Time Mode",
  },
  "Phaser-Flanger": {
    "LFO 1 Freq": "Mod Freq",
    "LFO 1 Sync": "Mod Sync",
    "LFO 1 Synced": "Mod Rate",
    "LFO 2 Freq": "Mod Freq 2",
    "LFO 2 Sync": "Mod Sync 2",
    "LFO 2 Synced": "Mod Rate 2",
  },
  Utility: { Output: "Gain" },
  Wavetable: {
    "Flt 1 Freq": "Filter 1 Freq",
    "LFO 1 Freq": "LFO 1 Rate",
    "LFO 1 Offset": "LFO 1 Phase Offset",
    "LFO 1 Synced": "LFO 1 S. Rate",
    "LFO 2 Freq": "LFO 2 Rate",
    "LFO 2 Synced": "LFO 2 S. Rate",
  },
};

/**
 * A param's name in the Live under test. Only Live 12.3 changes it.
 * @param device - The device
 * @param name - The param's name in current Live
 * @returns The name to send and expect
 */
export function paramName(device: string, name: string): string {
  return LIVE_12_3 ? (NAMES_IN_LIVE_12_3[device]?.[name] ?? name) : name;
}
