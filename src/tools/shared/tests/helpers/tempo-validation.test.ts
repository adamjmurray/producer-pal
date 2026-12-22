// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { MAX_TEMPO, MIN_TEMPO, TEMPO_REFUSAL } from "#src/tools/constants.ts";
import { validateTempo } from "#src/tools/shared/helpers/tempo-validation.ts";

describe("validateTempo", () => {
  it("lets a tempo in range, or none, through", () => {
    expect(() => validateTempo(undefined)).not.toThrow();
    expect(() => validateTempo(null)).not.toThrow();
    expect(() => validateTempo(MIN_TEMPO)).not.toThrow();
    expect(() => validateTempo(MAX_TEMPO)).not.toThrow();
  });

  it("refuses a tempo out of range with Live's range, and no hint", () => {
    expect(() => validateTempo(MAX_TEMPO + 1)).toThrow(
      new Error(TEMPO_REFUSAL),
    );
    expect(() => validateTempo(MIN_TEMPO - 1)).toThrow(
      new Error(TEMPO_REFUSAL),
    );
  });

  it("says how to turn tempo off where the caller can", () => {
    expect(() => validateTempo(MAX_TEMPO + 1, -1)).toThrow(
      new Error(`${TEMPO_REFUSAL} Pass -1 to disable it.`),
    );
  });

  it("lets the disable value through", () => {
    expect(() => validateTempo(-1, -1)).not.toThrow();
  });
});
