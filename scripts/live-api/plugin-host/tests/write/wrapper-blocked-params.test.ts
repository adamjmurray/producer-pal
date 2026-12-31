// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { loadWrapper } from "../wrapper-test-helpers.ts";

const NAMES = ["Next Preset", "Cutoff"];

/**
 * Run one request on a wrapper with a "Next Preset" and a "Cutoff" param.
 * @param request - The request, as Producer Pal sends it
 * @returns The answer, and the values each param was set to
 */
function run(request: object): {
  reply: Record<string, unknown>;
  sent: Record<string, number[]>;
} {
  const values = [0, 0];
  const sent: Record<string, number[]> = { "Next Preset": [], Cutoff: [] };
  const rig = loadWrapper("Plug", (...args) => {
    if (args[1] === "get") {
      const index = args[2] as number;
      const value = values[index - 1] as number;

      rig.run(`pval(${index}, ${value}, "${value.toFixed(2)}")`);
    } else if (typeof args[1] === "number") {
      values[args[1] - 1] = args[2] as number;
      sent[NAMES[args[1] - 1] as string]?.push(args[2] as number);
    }
  });

  rig.nameParams(...NAMES);

  // Through JSON, as a reply goes: the result is from another realm.
  const reply = JSON.parse(
    rig.run(`JSON.stringify(handle(${JSON.stringify(request)}))`) as string,
  ) as Record<string, unknown>;

  return { reply, sent };
}

const ONE = { text: "1", number: 1, bare: true };
const REFUSAL =
  '"Next Preset" is blocked: setting it tries many values, and the plug-in ' +
  "may act on each one. Only the user should change the block list " +
  "(blockedPluginParams in ~/.producer-pal/settings.json)";

describe("wrapper blocked params", () => {
  it.each([{ index: 1 }, { name: "next preset" }])(
    "refuses a write to %o without touching the param",
    (target) => {
      const { reply, sent } = run({
        op: "write",
        params: [
          { ...target, ...ONE },
          { index: 2, ...ONE },
        ],
        blocked: [" PRESET "],
      });

      expect(reply.params).toStrictEqual([
        { ok: false, kind: "blocked", error: REFUSAL },
        expect.objectContaining({ ok: true, name: "Cutoff" }),
      ]);
      expect(sent["Next Preset"]).toStrictEqual([]);
      expect(sent.Cutoff?.length).toBeGreaterThan(1);
    },
  );

  it("refuses to look up an envelope's display values without touching the param", () => {
    const { reply, sent } = run({
      op: "find",
      index: 1,
      values: [ONE, { ...ONE, text: "0", number: 0 }],
      blocked: ["preset"],
    });

    expect(reply.values).toStrictEqual([
      { error: REFUSAL },
      { error: REFUSAL },
    ]);
    expect(sent["Next Preset"]).toStrictEqual([]);
  });

  it.each([{ blocked: ["macro"] }, { blocked: [] }, {}])(
    "writes a param %o doesn't match",
    (rest) => {
      const { reply } = run({
        op: "write",
        params: [{ index: 1, ...ONE }],
        ...rest,
      });

      expect(reply.params).toStrictEqual([
        expect.objectContaining({ ok: true, name: "Next Preset" }),
      ]);
    },
  );
});
