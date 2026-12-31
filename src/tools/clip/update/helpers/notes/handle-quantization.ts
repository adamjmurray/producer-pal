// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { RENDERED_CHANGES } from "../entries/rendered-changes.ts";
import { CLIP_IS_AUDIO, ignoredText } from "#src/shared/max/ignored-wording.ts";
import { noteNameToMidi } from "#src/shared/pitch.ts";
import { readClipNotes } from "#src/tools/shared/clip/clip-notes.ts";
import {
  type ClipReasons,
  ignoreClipParams,
  noteLanded,
} from "../entries/clip-reasons.ts";
import { reportMutedQuantize } from "./muted-note-effects.ts";
import { QUANTIZE_GRID, QUANTIZE_GRID_ALIASES } from "./quantize-grid.ts";

interface QuantizationOptions {
  /** Quantization strength 0-1 */
  quantize?: number;
  /** Note grid value */
  quantizeGrid?: string;
  /** Limit to specific pitch as note name, e.g., C3, D#4 (optional) */
  quantizePitch?: string;
}

/**
 * Handle quantization for MIDI clips
 * @param clip - The clip to quantize
 * @param reasons - What each clip has to say beyond its result, added to
 * @param options - Quantization options
 * @param options.quantize - Quantization strength 0-1 (defaults to 1)
 * @param options.quantizeGrid - Note grid value (defaults to 1/16)
 * @param options.quantizePitch - Limit to specific pitch (optional)
 */
export function handleQuantization(
  clip: LiveAPI,
  reasons: ClipReasons,
  { quantize, quantizeGrid, quantizePitch }: QuantizationOptions,
): void {
  if (quantize == null && quantizeGrid == null && quantizePitch == null) {
    return;
  }

  // Grid or pitch alone means "quantize fully"; strength defaults to 1
  const strength = quantize ?? 1;

  // Skip for audio clips. Grid or pitch alone triggers quantization, so name
  // what the caller sent rather than a `quantize` they may not have.
  if ((clip.getProperty("is_midi_clip") as number) <= 0) {
    const sent = [
      quantize != null ? "quantize" : null,
      quantizeGrid != null ? "quantizeGrid" : null,
      quantizePitch != null ? "quantizePitch" : null,
    ].filter((param) => param != null);

    ignoreClipParams(reasons, clip.id, sent, ignoredText(sent, CLIP_IS_AUDIO));

    return;
  }

  // Default to 1/16 when no grid given: the finest common grid, so it moves
  // notes the least (safest when the model didn't specify one).
  const requestedGrid = quantizeGrid ?? "1/16";

  // Bridge n/N note-value aliases to their native grid form before lookup
  const grid = QUANTIZE_GRID_ALIASES[requestedGrid] ?? requestedGrid;
  const gridValue = QUANTIZE_GRID[grid];

  // Live quantizes muted notes too; the model can't see them, so say how many
  // moved. The read before is the only one a clip with no muted notes costs.
  const before = readClipNotes(clip);
  // Refused up front by updateClip, so this reads back a known-good name.
  const midiPitch =
    quantizePitch == null ? null : (noteNameToMidi(quantizePitch) as number);

  if (midiPitch == null) {
    clip.call("quantize", gridValue, strength);
  } else {
    clip.call("quantize_pitch", midiPitch, gridValue, strength);
  }

  // Whether a note was off the grid would take another read, so this counts any
  // it could have moved.
  const couldMove = [...before.visible, ...before.muted].some(
    ({ pitch }) => midiPitch == null || pitch === midiPitch,
  );

  if (couldMove && strength > 0) {
    noteLanded(reasons, RENDERED_CHANGES.quantize, { id: clip.id });
  }

  reportMutedQuantize(clip, reasons, before);
}
