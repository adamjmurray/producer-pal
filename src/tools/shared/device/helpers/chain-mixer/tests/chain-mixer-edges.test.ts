// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// The corners of a chain's mixer: values Live doesn't give as numbers, sends
// with no return chain to name them, and what a scalar send says about
// automation.

import "#src/live-api-adapter/live-api-extensions.ts";

import { describe, expect, it } from "vitest";
import {
  automatedParam,
  registerMockObject,
} from "#src/test/mocks/mock-registry.ts";
import { AUTOMATION_OVERRIDDEN } from "#src/tools/shared/arrangement/tracks/automation-override.ts";
import { newTargetNotes } from "#src/tools/shared/helpers/target-notes.ts";
import {
  applyChainMixer,
  rackPath,
  readChainMixerAndParams,
} from "../chain-mixer.ts";
import {
  chainApi,
  registerChainWithMixer,
  registerChainWithSends,
  registerReturnChains,
} from "./chain-mixer-test-helpers.ts";

describe("rackPath", () => {
  it.each([
    ["live_set tracks 0 devices 1 chains 2", "live_set tracks 0 devices 1"],
    ["live_set tracks 0 devices 1 chains 12", "live_set tracks 0 devices 1"],
    [
      "live_set tracks 0 devices 1 return_chains 3",
      "live_set tracks 0 devices 1",
    ],
    [
      "live_set tracks 0 devices 1 chains 2 devices 0 chains 1",
      "live_set tracks 0 devices 1 chains 2 devices 0",
    ],
  ])("takes the chain off %s", (path, rack) => {
    registerMockObject("chain", { path, type: "Chain" });

    expect(rackPath(LiveAPI.from(path))).toBe(rack);
  });
});

describe("readChainMixer - a fader that reads as no number", () => {
  it("reports neither gain nor pan, even when showing the fader", () => {
    registerChainWithMixer({ gainDb: "n/a", pan: "n/a" });

    expect(readChainMixerAndParams(chainApi(), true).values).toStrictEqual({});
  });
});

describe("readChainMixerAndParams - the names of the sends", () => {
  it("names a send after its return chain, or by its number when none is there", () => {
    registerChainWithMixer({
      sends: [
        { value: 0, display_value: -70 },
        { value: 0, display_value: -70 },
      ],
    });
    registerReturnChains("a Delay");

    const { automatable } = readChainMixerAndParams(chainApi());
    const names = automatable.map(([name]) =>
      typeof name === "function" ? name() : name,
    );

    expect(names).toStrictEqual([
      "gainDb",
      "pan",
      "send a Delay",
      "send Return 2",
    ]);
  });
});

describe("applyChainMixer - sends", () => {
  it("keeps each send that named no return its own refusal", () => {
    registerChainWithSends();

    const applied = applyChainMixer(
      chainApi(),
      {
        sends: [
          { return: "Nowhere", gainDb: -6 },
          { return: "Elsewhere", gainDb: -6 },
        ],
      },
      newTargetNotes(),
    );

    expect(applied.sends).toStrictEqual([
      {
        return: "Nowhere",
        ok: false,
        detail:
          'no return chain matching "Nowhere" (returns: a Delay, b Reverb)',
      },
      {
        return: "Elsewhere",
        ok: false,
        detail:
          'no return chain matching "Elsewhere" (returns: a Delay, b Reverb)',
      },
    ]);
  });

  it("says a send written alone overrode its automation", () => {
    const [first] = registerChainWithSends();

    automatedParam(first!, 1, true);

    const applied = applyChainMixer(
      chainApi(),
      { sendGainDb: -12, sendReturn: "a Delay" },
      newTargetNotes(),
    );

    expect(applied.sends?.[0]?.detail).toContain(AUTOMATION_OVERRIDDEN);
  });
});
