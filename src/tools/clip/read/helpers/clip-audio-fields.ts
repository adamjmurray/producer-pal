// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { appendDetail } from "#src/tools/shared/helpers/entry-details.ts";
import { liveGainToDb } from "#src/tools/shared/helpers/gain-conversion.ts";
import { type ReadClipResult } from "../read-clip.ts";
import {
  processWarpMarkers,
  WARP_MODE_MAPPING,
} from "./clip-region-and-warp.ts";

/**
 * Process audio clip specific properties
 * @param result - Result object to add properties to
 * @param clip - LiveAPI clip object
 * @param includeSample - Whether to include base audio properties
 * @param includeWarp - Whether to include warp properties
 */
export function addAudioProperties(
  result: ReadClipResult,
  clip: LiveAPI,
  includeSample: boolean,
  includeWarp: boolean,
): void {
  // Base audio properties (gated behind includeSample)
  if (includeSample) {
    const gainDb = liveGainToDb(clip.getProperty("gain") as number);

    if (gainDb !== 0) {
      result.gainDb = gainDb;
    }

    const filePath = clip.getProperty("file_path") as string | null;

    if (filePath) {
      result.sampleFile = filePath;
    }

    const pitchCoarse = clip.getProperty("pitch_coarse") as number;
    const pitchFine = clip.getProperty("pitch_fine") as number;
    const pitchShift = pitchCoarse + pitchFine / 100;

    if (pitchShift !== 0) {
      result.pitchShift = pitchShift;
    }
  }

  // Warp properties (gated behind includeWarp)
  if (includeWarp) {
    result.sampleLength = clip.getProperty("sample_length") as number;
    result.sampleRate = clip.getProperty("sample_rate") as number;
    result.warping = (clip.getProperty("warping") as number) > 0;

    const warpModeValue = clip.getProperty("warp_mode") as number;

    result.warpMode = WARP_MODE_MAPPING[warpModeValue] ?? "unknown";

    // Warp markers are work-in-progress: debug builds only (build:debug)
    if (process.env.ENABLE_WARP_MARKERS === "true") {
      const { markers, detail } = processWarpMarkers(clip);

      if (markers !== undefined) {
        result.warpMarkers = markers;
      }

      if (detail != null) {
        appendDetail(result, detail);
      }
    }
  }
}
