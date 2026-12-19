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
