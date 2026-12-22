// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

/** One band's power on each side, and the left x right cross term. */
export interface SidePower {
  l: number;
  r: number;
  lr: number;
}

/** How a mixer sends its input to its output: outL = a·L + b·R, outR = c·L + d·R. */
export interface PanStage {
  a: number;
  b: number;
  c: number;
  d: number;
}

/**
 * Live's pan, measured in Live 12: constant power. In stereo mode it acts as a
 * balance, unity at the centre and +3 dB on the near side at full pan. In split
 * mode each input channel is panned on its own, unity at full pan.
 * @param mixer - The track's mixer_device
 * @returns The pan as a matrix
 */
export function panStage(mixer: LiveAPI): PanStage {
  const value = (name: string): number =>
    Number(mixer.child(name).getProperty("value")) || 0;

  if (Number(mixer.getProperty("panning_mode")) === 1) {
    const [lc, ls] = cosSin(value("left_split_stereo"));
    const [rc, rs] = cosSin(value("right_split_stereo"));

    return { a: lc, b: rc, c: ls, d: rs };
  }

  const [cos, sin] = cosSin(value("panning"));

  return { a: Math.SQRT2 * cos, b: 0, c: 0, d: Math.SQRT2 * sin };
}

/**
 * Pass one band's power through a pan and a gain.
 * @param p - The band's power before
 * @param pan - The pan
 * @param gainDb - The fader's gain
 * @returns The band's power after
 */
export function throughMixer(
  p: SidePower,
  pan: PanStage,
  gainDb: number,
): SidePower {
  const { a, b, c, d } = pan;
  const g = 10 ** (gainDb / 10);

  // Sides that cancel can round to just under 0, and no power is negative.
  return {
    l: g * Math.max(0, a * a * p.l + b * b * p.r + 2 * a * b * p.lr),
    r: g * Math.max(0, c * c * p.l + d * d * p.r + 2 * c * d * p.lr),
    lr: g * (a * c * p.l + b * d * p.r + (a * d + b * c) * p.lr),
  };
}

// cos and sin of the pan angle: 0 at full left, π/2 at full right.
function cosSin(pan: number): [number, number] {
  const angle = ((Math.min(1, Math.max(-1, pan)) + 1) * Math.PI) / 4;

  return [Math.cos(angle), Math.sin(angle)];
}
