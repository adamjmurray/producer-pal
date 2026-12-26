// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

const phases = 1024;

/**
 * @param source - Stereo float samples
 * @param rate - Source sample rate
 * @param target - Preview sample rate
 * @param frames - Rounded output length
 * @returns Interleaved PCM16 and whether conversion clipped the preview
 */
export function resamplePreview(
  source: Float32Array,
  rate: number,
  target: number,
  frames: number,
): { pcm: Buffer; clipped: boolean } {
  const output = new Int16Array(2 * frames);
  const filters = new Map<number, Float64Array>();
  const cutoff = Math.min(1, target / rate) * 0.94;
  const radius = Math.ceil(16 / cutoff);
  let clipped = false;

  for (let i = 0; i < frames; i++) {
    let left = source[2 * i] as number;
    let right = source[2 * i + 1] as number;

    if (rate !== target) {
      const position = (i * rate) / target;
      const center = Math.floor(position);
      const phase = Math.round((position - center) * phases);
      let filter = filters.get(phase);

      if (filter == null) {
        filter = lowPass(radius, cutoff, phase / phases);
        filters.set(phase, filter);
      }

      left = 0;
      right = 0;

      for (let j = 0; j < filter.length; j++) {
        const index = Math.min(
          source.length - 2,
          Math.max(0, 2 * (center + j - radius + 1)),
        );
        const weight = filter[j] as number;

        left += weight * (source[index] as number);
        right += weight * (source[index + 1] as number);
      }

      left = Math.fround(left);
      right = Math.fround(right);
    }

    if (Math.abs(left) > 1 || Math.abs(right) > 1) {
      clipped = true;
    }

    output[2 * i] = quantize(left);
    output[2 * i + 1] = quantize(right);
  }

  return { pcm: Buffer.from(output.buffer), clipped };
}

// A Blackman-windowed sinc rejects frequencies above the lower Nyquist limit.
function lowPass(radius: number, cutoff: number, phase: number): Float64Array {
  const weights = new Float64Array(2 * radius);
  let sum = 0;

  for (let j = 0; j < weights.length; j++) {
    const x = Math.PI * (j - radius + 1 - phase);
    const sinc = x === 0 ? cutoff : Math.sin(cutoff * x) / x;
    const window =
      0.42 + 0.5 * Math.cos(x / radius) + 0.08 * Math.cos((2 * x) / radius);

    weights[j] = sinc * window;
    sum += sinc * window;
  }

  return weights.map((value) => value / sum);
}

function quantize(sample: number): number {
  return Math.min(32767, Math.max(-32768, Math.round(sample * 32768)));
}
