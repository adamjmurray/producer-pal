// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { hearsAudio } from "./hears-audio.ts";
import { parseModelArg } from "#evals/shared/parse-model-arg.ts";

describe("hearsAudio", () => {
  it.each([
    ["codex-code/gpt-6.3-astra", true],
    ["codex-code/gpt-6.2-astra", false],
    ["codex-code/luna", false],
    // The same model through a client that doesn't pass the audio on.
    ["openai/gpt-6.3-astra", false],
  ])("%s: %s", (model, hears) => {
    expect(hearsAudio(parseModelArg(model))).toBe(hears);
  });
});
