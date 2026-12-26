// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { mockNonExistentObjects } from "#src/test/mocks/mock-registry.ts";
import { listen } from "#src/tools/session/listen.ts";
import {
  installCapture,
  take,
} from "#src/tools/session/tests/listen/listen-fixtures.ts";
import { type WriteToolAdapter } from "../../write-conformance-types.ts";

export const listenAdapter: WriteToolAdapter = {
  tool: "ppal-listen",
  run: async (args) => {
    const { inputs } = await listen({ ...take, ...args });
    const entries = inputs as object[];

    return entries.length === 1 ? entries[0] : entries;
  },
  na: {
    namedTwice: "a duplicated input makes the simultaneous pass ambiguous",
    newTwice: "no objects created",
    replacedLater: "no objects moved or overwritten",
    unparsableDestination: "no destinations",
    unappliable: "the whole pass must be routable before playback",
    midway: "all sources play together",
    afterChange: "the arm is a whole-call step",
    wrongLength: "no paired value lists",
    countWithDestinations: "no count or destinations",
    leftBehind: "no scenes or chains created",
  },
  many: (n) => {
    installCapture();
    const order = [2, 0, 1].slice(0, n);

    return {
      args: { path: order.map((i) => `t${i}`).join(",") },
      expected: order.map((i) => ({ path: `t${i}`, id: String(20 + i) })),
    };
  },
  unparsable: () => {
    installCapture();

    return { path: "t0,not-a-path" };
  },
  refusals: [{ path: "t0,t0" }, { path: "t1,,t0" }, { path: "t0,t4" }, {}].map(
    (args) => () => {
      installCapture();

      return args;
    },
  ),
  loneSkipped: () => {
    installCapture();
    mockNonExistentObjects();

    return { args: { id: "999999" }, detail: "999999" };
  },
  wholeCallThrows: () => {
    installCapture({ start: { success: false, error: "DSP off" } });

    return {
      args: { path: "t0" },
      message: "DSP off",
      landed: "capture armed",
    };
  },
};
