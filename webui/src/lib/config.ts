// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import {
  ANTHROPIC_MODELS,
  GEMINI_MODELS,
  MISTRAL_MODELS,
  OLLAMA_MODELS,
  OPENAI_MODELS,
  OPENROUTER_MODELS,
  VERCEL_MODELS,
} from "#webui/lib/constants/models";

export {
  SYSTEM_INSTRUCTION,
  resolveSystemInstruction,
} from "#src/shared/config";

export const CHAT_UI_DOCS_URL = "https://producer-pal.org/guide/chat-ui";

export const CONTEXT_DOCS_URL = "https://producer-pal.org/guide/context";

export const REMOTE_SCRIPT_DOCS_URL =
  "https://producer-pal.org/guide/remote-script";

export const FINISH_INSTALLATION_DOCS_URL =
  "https://producer-pal.org/installation#finish-the-installation";

export const SUBSCRIPTION_INSTALL_DOCS_URL =
  "https://producer-pal.org/installation#option-1-use-your-subscription";

export const AI_COSTS_DOCS_URL =
  "https://producer-pal.org/support#ai-costs-and-results";

export const PLAIN_HTTP_KEYS_DOCS_URL =
  "https://producer-pal.org/installation/remote-access#api-keys-over-plain-http";

const ALL_MODELS = [
  ...ANTHROPIC_MODELS,
  ...GEMINI_MODELS,
  ...OPENAI_MODELS,
  ...MISTRAL_MODELS,
  ...OPENROUTER_MODELS,
  ...VERCEL_MODELS,
  ...OLLAMA_MODELS,
];

export const getModelName = (modelId: string): string =>
  (ALL_MODELS.find((m) => m.value === modelId)?.label ?? modelId).replaceAll(
    /^\[.*?]\s*/g,
    "",
  );
