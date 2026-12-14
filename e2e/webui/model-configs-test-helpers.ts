// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { DEFAULT_MODELS } from "../../webui/src/lib/constants/models";
import { type LiveModelConfig } from "./webui-test-helpers";

/** Each first-party provider's default model. */
export const DEFAULT_MODEL_CONFIGS: LiveModelConfig[] = [
  {
    provider: "gemini",
    providerLabel: "Google",
    model: DEFAULT_MODELS.gemini,
    modelLabel: "Default",
    envKey: "GEMINI_KEY",
  },
  {
    provider: "openai",
    providerLabel: "OpenAI",
    model: DEFAULT_MODELS.openai,
    modelLabel: "Default",
    envKey: "OPENAI_KEY",
  },
  {
    provider: "mistral",
    providerLabel: "Mistral",
    model: DEFAULT_MODELS.mistral,
    modelLabel: "Default",
    envKey: "MISTRAL_KEY",
  },
];
