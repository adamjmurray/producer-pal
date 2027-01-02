// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

// Main, three taps and plugphasor~ share a frame.
export const CAPTURE_CHANNELS = 9;

const incomplete =
  "Incomplete capture. Shorten the passage or increase preroll.";

interface HostClock {
  running: number;
  flags: number;
  ppq: number;
}

interface CaptureRange {
  from: number;
  begin: number;
  end: number;
  bars: number[];
  tail: number;
}

export interface CaptureTiming {
  sampleRate: number;
  range: CaptureRange;
  requestedBars: number;
  firstClock: HostClock;
  lastClock: HostClock;
  offsetFrames: number;
}

interface Cut {
  clockStartFrame: number;
  startFrame: number;
  frames: number;
}

/**
 * @param samples - Interleaved Max recording with beat phase last
 * @param timing - Live positions, host clocks and signed delay correction
 * @returns One shared cut for every channel
 */
export function captureClockCut(
  samples: Float32Array,
  timing: CaptureTiming,
): Cut {
  const { sampleRate, range, requestedBars } = timing;
  const { begin, from } = range;
  const end = musicalEnd(range, requestedBars);

  verifyHostTime(timing, end);
  const count = samples.length / CAPTURE_CHANNELS;
  const maxStep = 17 / sampleRate;
  const phase = (i: number) =>
    samples[(i + 1) * CAPTURE_CHANNELS - 1] as number;
  const first = firstMovement(phase, count, maxStep, from);
  let prev = first.frame;
  let q = first.ppq;
  let clockStartFrame = first.frameAt(begin);
  let finish = first.frameAt(end);
  let cut: Cut | undefined;

  for (let frame = prev + 1; frame < count; frame++) {
    const x = phase(frame);
    const elapsed = frame - prev;

    // Live may hold phase at 1 until the next MSP vector.
    if (x === 1 && phase(prev) === 1 && elapsed <= 128) {
      continue;
    }

    let delta = x - phase(prev);

    if (delta < -0.5) {
      delta++;
    }

    if (x < 0 || x > 1 || delta <= 0 || delta >= maxStep * elapsed) {
      throw new Error(
        `Discontinuous host phase at frame ${frame}. Retry both sources in shorter overlapping windows.`,
      );
    }

    const next = q + delta;

    if (clockStartFrame == null && next >= begin) {
      clockStartFrame = prev + Math.round((elapsed * (begin - q)) / delta);
    }

    if (finish == null && next >= end) {
      finish = prev + Math.round((elapsed * (end - q)) / delta);
    }

    if (clockStartFrame != null && finish != null) {
      cut ??= checkGuard(clockStartFrame, finish, count, timing);

      if (
        frame >=
        Math.max(clockStartFrame + cut.frames, cut.startFrame + cut.frames - 1)
      ) {
        return cut;
      }
    }

    prev = frame;
    q = next;
  }

  throw new Error(incomplete);
}

function verifyHostTime(
  { firstClock, lastClock, range: { from } }: CaptureTiming,
  end: number,
): void {
  if (
    !validClock(firstClock) ||
    !validClock(lastClock) ||
    firstClock.ppq < from - 0.01 ||
    firstClock.ppq >= from + 1 ||
    lastClock.ppq < end
  ) {
    throw new Error(
      "Cannot verify host time. Increase preroll and check Live sync.",
    );
  }
}

function checkGuard(
  clockStartFrame: number,
  finish: number,
  count: number,
  timing: CaptureTiming,
): Cut {
  const {
    sampleRate,
    offsetFrames,
    range: { tail },
  } = timing;
  const startFrame = clockStartFrame + offsetFrames;
  const frames = finish - clockStartFrame + Math.round(tail * sampleRate);

  if (finish <= clockStartFrame || clockStartFrame + frames >= count) {
    throw new Error(incomplete);
  }

  if (
    !Number.isSafeInteger(offsetFrames) ||
    Math.abs(offsetFrames) > sampleRate * 0.2 ||
    startFrame < 0 ||
    startFrame + frames > count
  ) {
    throw new Error("Invalid delay correction or insufficient guard audio");
  }

  return { clockStartFrame, startFrame, frames };
}

function validClock(clock: HostClock | undefined): boolean {
  return (
    clock?.running === 1 &&
    (clock.flags & 18) === 18 &&
    Number.isFinite(clock.ppq)
  );
}

function musicalEnd(range: CaptureRange, requestedBars: number): number {
  const { from, begin, end, bars, tail } = range;

  if (!(
    from >= 0 &&
    from <= begin &&
    begin < end &&
    Number.isFinite(end) &&
    tail >= 0 &&
    tail <= 60
  )) {
    throw new Error("Invalid capture range");
  }

  if (requestedBars === 0) {
    return end;
  }

  if (
    requestedBars < 0 ||
    bars.length !== Math.ceil(requestedBars) + 1 ||
    bars[0] !== begin ||
    bars.at(-1) !== end ||
    bars.some((q, i) => i > 0 && !(q > (bars[i - 1] as number)))
  ) {
    throw new Error("Invalid bar boundaries");
  }

  // Locate the last partial bar in quarter notes before following the tempo map.
  const last = bars.at(-2) as number;

  return last + (requestedBars % 1 || 1) * (end - last);
}

function firstMovement(
  phase: (i: number) => number,
  count: number,
  maxStep: number,
  from: number,
) {
  // The stopped phase can still belong to the previous take.
  for (let frame = 0; frame + 8 < count; frame++) {
    const x = phase(frame);
    const delta = phase(frame + 1) - x;
    const step = (phase(frame + 8) - x) / 8;

    if (!(
      x >= 0 &&
      x < 1 &&
      delta > 0 &&
      delta < maxStep &&
      step > delta / 8 &&
      step < maxStep
    )) {
      continue;
    }

    const ppq = Math.round(from - x) + x;
    const origin = Math.round(frame - (ppq - from) / step);

    if (origin < 0 || Math.abs(origin - frame) > 256) {
      throw new Error("Missed initial beat phase. Increase preroll.");
    }

    return {
      frame,
      ppq,
      frameAt: (beat: number) =>
        beat <= ppq ? origin + Math.round((beat - from) / step) : undefined,
    };
  }

  throw new Error("No moving host clock");
}
