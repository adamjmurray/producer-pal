// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

// Live's audio side as measured in Live 12.4, feeding the real listener.genexpr:
//
// - plugphasor~: 0 to 1 per quarter note, worked out per vector: 64 samples, or
//   the audio buffer if that is smaller. A start, jump or stop shows from the next
//   vector on. It holds its value while stopped.
// - With 64-sample vectors, it holds 0 for one that starts right on a beat. With
//   32, it runs a sample ahead, and on a jump it holds its value to the last
//   sample of the next vector.
// - plugsync~'s song position: one value per vector, one vector late.
// - Latency ahead of the device delays the audio, and neither of those.

import { loadGenCode, type GenCode } from "./listener-genexpr.ts";
import { constant } from "./listener-script-test-helpers.ts";

/** A stretch of the song playing straight through, in samples and beats. */
export interface Stretch {
  from: number;
  to: number;
  beats: number;
  samplesPerBeat: number;
}

export interface Song {
  stretches: Stretch[];
  /** The sample at a position, in beats */
  level: (beats: number) => number;
}

interface Setup {
  rate: number;
  song: Song;
  /** Samples of latency ahead of the device */
  latency?: number;
  /** Samples per vector: 64 by default, 32 with a 32-sample audio buffer */
  vector?: number;
  /** Whether to run the filters, which is slow */
  filters?: boolean;
}

const mod1 = (x: number): number => x - Math.floor(x);

const beatsAt = (stretch: Stretch, sample: number): number =>
  stretch.beats + (sample - stretch.from) / stretch.samplesPerBeat;

/** The gen~ of one listener in a playing song, run up to a sample at a time. */
export class AudioModel {
  /** The stats buffer */
  readonly stats = new Float32Array(
    constant("PIECES_AT") + constant("PIECES") * constant("PIECE_SIZE"),
  );

  /** Off, the device hears nothing and its gen~ stands still. */
  on = true;
  readonly #gen: GenCode;
  readonly #size: number;
  #now = 0;
  #ramp = 0;

  constructor(private setup: Setup) {
    this.#gen = loadGenCode(this.stats, setup.rate, setup.filters);
    this.#size = setup.vector ?? 64;
  }

  /**
   * @param name - A Param of the gen~
   * @param value - What to set it to
   */
  set(name: string, value: number): void {
    this.#gen.set(name, value);
  }

  /**
   * @param sample - Where to run to; the audio is worked out in whole vectors
   */
  runTo(sample: number): void {
    while (this.#now + this.#size <= sample) {
      this.#vector();
    }
  }

  #vector(): void {
    const start = this.#now;
    const size = this.#size;
    const playing = this.#stretchAt(start);
    const before = this.#stretchAt(start - size);
    const ramp = this.#rampFrom(start, playing, before);

    if (before != null) {
      this.set("beats", beatsAt(before, start - size));
    }

    const heard = start - (this.setup.latency ?? 0);
    const stretch = this.#stretchAt(heard);
    const whole = stretch === this.#stretchAt(heard + size - 1);

    for (let i = 0; i < size; i++) {
      if (playing != null) {
        this.#ramp = ramp(i, this.#ramp);
      }

      if (!this.on) {
        continue;
      }

      const from = whole ? stretch : this.#stretchAt(heard + i);
      const audio =
        from == null ? 0 : this.setup.song.level(beatsAt(from, heard + i));

      this.#gen.tick(audio, audio, this.#ramp);
    }

    this.#now += size;
  }

  // The ramp's value at each sample of a vector, from the one before it.
  #rampFrom(
    start: number,
    playing: Stretch | undefined,
    before: Stretch | undefined,
  ): (i: number, last: number) => number {
    if (playing == null) {
      return (_, last) => last;
    }

    const first = beatsAt(playing, start);
    const at = (i: number): number => mod1(first + i / playing.samplesPerBeat);

    if (this.#size < 64) {
      const jumped = before != null && before !== playing;

      return (i, last) => (jumped && i < this.#size - 1 ? last : at(i + 1));
    }

    const onBeat = Math.abs(first - Math.round(first)) < 1e-9;

    return (i) => (onBeat ? 0 : at(i));
  }

  #stretchAt(sample: number): Stretch | undefined {
    return this.setup.song.stretches.find(
      ({ from, to }) => from <= sample && sample < to,
    );
  }
}
