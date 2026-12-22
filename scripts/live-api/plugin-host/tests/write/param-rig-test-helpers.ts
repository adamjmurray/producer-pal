// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { loadWrapper, type Rig } from "../wrapper-test-helpers.ts";

export interface ParamRig {
  rig: Rig;
  /** The values sent to the param */
  sent: unknown[];
  /** Where the param sits now */
  current: () => number;
  /** How many times it was read */
  gets: () => number;
}

/**
 * A wrapper over one param, "P", whose display is a function of its 0-1 value.
 *
 * @param display - What the param shows at a value
 * @param start - Where the param sits to begin with
 * @param answer - Whether the nth read gets an answer; "throw" is a vst~ that's gone
 * @param plugin - The loaded plug-in, if any
 * @returns The rig and what happened to the param
 */
export function loadParamRig(
  display: (value: number) => string,
  start: number,
  answer: (n: number) => boolean | "throw" = () => true,
  plugin: string | null = "Plug",
): ParamRig {
  let current = start;
  let gets = 0;
  const sent: unknown[] = [];
  const rig = loadWrapper(plugin, (...args) => {
    if (args[1] === "get") {
      const reply = answer(++gets);

      if (reply === "throw") {
        throw new Error("vst~ gone");
      }

      if (reply) {
        rig.run(`pval(1, ${current}, ${JSON.stringify(display(current))})`);
      }
    } else if (typeof args[2] === "number") {
      sent.push(args[2]);
      current = args[2];
    }
  });

  rig.run('pname("P")');

  return { rig, sent, current: () => current, gets: () => gets };
}

/** What the wrapper answers for one param written. */
export interface Landed {
  ok: boolean;
  display?: string;
  scale?: number;
  floor?: boolean;
  range?: { from: string; to: string; words?: string[] };
  value?: number;
  error?: string;
  kind?: string;
}

/**
 * Write one entry to a param, "P", whose display is a function of its 0-1 value.
 *
 * @param display - What the param shows at a value
 * @param start - Where the param sits before the write
 * @param entry - The value to write, as the wrapper takes it
 * @param rest - Gets where the param sits after
 * @returns The wrapper's answer
 */
export function writeTo(
  display: (value: number) => string,
  start: number,
  entry: object,
  rest: { at?: number } = {},
): Landed {
  const { rig, current } = loadParamRig(display, start);

  // Through JSON, as a reply goes: the result is from another realm.
  const [result] = JSON.parse(
    rig.run(
      `JSON.stringify(writeParams(${JSON.stringify([{ name: "P", ...entry }])}))`,
    ) as string,
  ) as Landed[];

  rest.at = current();

  return result as Landed;
}

/** 0.02 to 20 kHz. */
export const khz = (v: number): string =>
  `${(0.02 + v * 19.98).toFixed(3)} kHz`;

/** -60 to 12 dB. */
export const decibels = (v: number): string => `${(v * 72 - 60).toFixed(2)} dB`;

/** Plain numbers up to 0.5, then percent. */
export const plainThenPercent = (v: number): string =>
  v < 0.5 ? v.toFixed(2) : `${(v * 100).toFixed(0)} %`;

/** 50L down to C, then up to 50R. */
export const pan = (v: number): string =>
  v === 0.5
    ? "C"
    : `${Math.round(Math.abs(v - 0.5) * 100)}${v < 0.5 ? "L" : "R"}`;
