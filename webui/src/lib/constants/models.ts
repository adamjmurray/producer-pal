// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { type Provider } from "#webui/types/settings";

/**
 * Model presets for each provider.
 * Convention: First item in each list is the default model for that provider.
 */

export type ModelKind = "realtime";

export interface ModelPresetItem {
  value: string;
  label: string;
  kind?: ModelKind;
}

export const OTHER_MODEL_OPTION = {
  value: "OTHER",
  label: "Other...",
} as const;

export const OPENAI_REALTIME_MODEL = "gpt-realtime-2.1";

/**
 * Gemini's recommended Live API model (audio-to-audio, low latency). Used as
 * the realtime fallback when the saved Gemini selection isn't itself a realtime
 * model, mirroring OPENAI_REALTIME_MODEL for the OpenAI side.
 */
export const GEMINI_REALTIME_MODEL = "gemini-4-live";

/**
 * Prebuilt voices for the Gemini Live API (distinct from OpenAI's
 * REALTIME_VOICES). The voice is set in the session config at connect time.
 * Labels include Google's tonal descriptor. All 30 are empirically verified to
 * produce audio on gemini-4-live; Puck is listed first as the
 * default. Source: Gemini TTS voice catalog (ai.google.dev).
 */
export const GEMINI_REALTIME_VOICES = [
  { value: "Puck", label: "Puck (Upbeat)" },
  { value: "Zephyr", label: "Zephyr (Bright)" },
  { value: "Charon", label: "Charon (Informative)" },
  { value: "Kore", label: "Kore (Firm)" },
  { value: "Fenrir", label: "Fenrir (Excitable)" },
  { value: "Leda", label: "Leda (Youthful)" },
  { value: "Orus", label: "Orus (Firm)" },
  { value: "Aoede", label: "Aoede (Breezy)" },
  { value: "Callirrhoe", label: "Callirrhoe (Easy-going)" },
  { value: "Autonoe", label: "Autonoe (Bright)" },
  { value: "Enceladus", label: "Enceladus (Breathy)" },
  { value: "Iapetus", label: "Iapetus (Clear)" },
  { value: "Umbriel", label: "Umbriel (Easy-going)" },
  { value: "Algieba", label: "Algieba (Smooth)" },
  { value: "Despina", label: "Despina (Smooth)" },
  { value: "Erinome", label: "Erinome (Clear)" },
  { value: "Algenib", label: "Algenib (Gravelly)" },
  { value: "Rasalgethi", label: "Rasalgethi (Informative)" },
  { value: "Laomedeia", label: "Laomedeia (Upbeat)" },
  { value: "Achernar", label: "Achernar (Soft)" },
  { value: "Alnilam", label: "Alnilam (Firm)" },
  { value: "Schedar", label: "Schedar (Even)" },
  { value: "Gacrux", label: "Gacrux (Mature)" },
  { value: "Pulcherrima", label: "Pulcherrima (Forward)" },
  { value: "Achird", label: "Achird (Friendly)" },
  { value: "Zubenelgenubi", label: "Zubenelgenubi (Casual)" },
  { value: "Vindemiatrix", label: "Vindemiatrix (Gentle)" },
  { value: "Sadachbia", label: "Sadachbia (Lively)" },
  { value: "Sadaltager", label: "Sadaltager (Knowledgeable)" },
  { value: "Sulafat", label: "Sulafat (Warm)" },
] as const;

export type GeminiRealtimeVoice =
  (typeof GEMINI_REALTIME_VOICES)[number]["value"];

export const DEFAULT_GEMINI_REALTIME_VOICE: GeminiRealtimeVoice = "Puck";

/**
 * Validates that a string is a known Gemini realtime voice id. Used when loading
 * a saved voice to guard against an OpenAI voice id (e.g. "marin") left over
 * from a provider switch.
 * @param value - Candidate voice id
 * @returns True if the value is one of GEMINI_REALTIME_VOICES
 */
export function isValidGeminiRealtimeVoice(
  value: string,
): value is GeminiRealtimeVoice {
  return GEMINI_REALTIME_VOICES.some((v) => v.value === value);
}

/**
 * Voice options accepted by OpenAI's Realtime API. Recommended by OpenAI:
 * `marin` or `cedar` for best audio quality. Once the model has emitted audio
 * in a session, the voice is locked for that session — we can change it
 * between sessions (Stop → Talk creates a fresh RealtimeAgent).
 */
export const REALTIME_VOICES = [
  { value: "marin", label: "Marin (recommended)" },
  { value: "cedar", label: "Cedar (recommended)" },
  { value: "alloy", label: "Alloy" },
  { value: "ash", label: "Ash" },
  { value: "ballad", label: "Ballad" },
  { value: "coral", label: "Coral" },
  { value: "echo", label: "Echo" },
  { value: "sage", label: "Sage" },
  { value: "shimmer", label: "Shimmer" },
  { value: "verse", label: "Verse" },
] as const;

export type RealtimeVoice = (typeof REALTIME_VOICES)[number]["value"];

export const DEFAULT_REALTIME_VOICE: RealtimeVoice = "marin";

/**
 * Validates that a string is a known realtime voice id. Used when loading
 * the saved voice from localStorage to guard against stale or hand-edited values.
 * @param value - Candidate voice id
 * @returns True if the value is one of REALTIME_VOICES
 */
export function isValidRealtimeVoice(value: string): value is RealtimeVoice {
  return REALTIME_VOICES.some((v) => v.value === value);
}

export const ANTHROPIC_MODELS = [
  { value: "claude-sonnet-5-6", label: "Claude Sonnet 5.6" },
  { value: "claude-opus-5-6", label: "Claude Opus 5.6" },
  { value: "claude-fable-5-2", label: "Claude Fable 5.2" },
  { value: "claude-haiku-5-5", label: "Claude Haiku 5.5" },
  OTHER_MODEL_OPTION,
];

export const GEMINI_MODELS: ModelPresetItem[] = [
  { value: "gemini-4-neon", label: "Gemini 4 Neon" },
  { value: "gemini-4-carbon", label: "Gemini 4 Carbon" },
  { value: "gemini-helium", label: "Gemini Helium" },
  {
    value: GEMINI_REALTIME_MODEL,
    label: "Gemini 4 Live (Voice)",
    kind: "realtime",
  },
  OTHER_MODEL_OPTION,
];

export const OPENAI_MODELS: ModelPresetItem[] = [
  { value: "gpt-6.1-terra", label: "GPT-6.1 Terra" },
  { value: "gpt-6.2-sol", label: "GPT-6.2 Sol" },
  { value: "gpt-6.3-astra", label: "GPT-6.3 Astra" },
  { value: "gpt-6-luna", label: "GPT-6 Luna" },
  {
    value: OPENAI_REALTIME_MODEL,
    label: "GPT Realtime 2.1 (Voice)",
    kind: "realtime",
  },
  {
    value: "gpt-realtime-2.1-mini",
    label: "GPT Realtime 2.1 Mini (Voice)",
    kind: "realtime",
  },
  OTHER_MODEL_OPTION,
];

export const MISTRAL_MODELS = [
  { value: "mistral-5-flash", label: "Mistral 5 Flash" },
  { value: "mistral-large-4", label: "Mistral Large 4" },
  { value: "mistral-5-nano", label: "Mistral 5 Nano" },
  OTHER_MODEL_OPTION,
];

export const OPENROUTER_MODELS = [
  // Paid models
  {
    value: "anthropic/claude-sonnet-5.6",
    label: "[Paid] Anthropic Claude Sonnet 5.6",
  },
  {
    value: "anthropic/claude-opus-5.6",
    label: "[Paid] Anthropic Claude Opus 5.6",
  },
  {
    value: "anthropic/claude-fable-5.2",
    label: "[Paid] Anthropic Claude Fable 5.2",
  },
  {
    value: "anthropic/claude-haiku-5.5",
    label: "[Paid] Anthropic Claude Haiku 5.5",
  },
  { value: "openai/gpt-6.1-terra", label: "[Paid] OpenAI GPT-6.1 Terra" },
  { value: "openai/gpt-6.2-sol", label: "[Paid] OpenAI GPT-6.2 Sol" },
  { value: "openai/gpt-6.3-astra", label: "[Paid] OpenAI GPT-6.3 Astra" },
  { value: "openai/gpt-6-luna", label: "[Paid] OpenAI GPT-6 Luna" },
  {
    value: "google/gemini-4-neon",
    label: "[Paid] Google Gemini 4 Neon",
  },
  {
    value: "google/gemini-4-carbon",
    label: "[Paid] Google Gemini 4 Carbon",
  },
  {
    value: "google/gemini-helium",
    label: "[Paid] Google Gemini Helium",
  },
  { value: "qwen/qwen4-max", label: "[Paid] Qwen 4 Max" },
  { value: "qwen/qwen4-35b-a3b", label: "[Paid] Qwen 4 35B A3B" },
  {
    value: "~deepseek/deepseek-flash-latest",
    label: "[Paid] DeepSeek Flash (latest)",
  },
  { value: "mistralai/mistral-5-flash", label: "[Paid] Mistral 5 Flash" },
  { value: "mistralai/mistral-large-4-0", label: "[Paid] Mistral Large 4" },
  {
    value: "moonshotai/kimi-k3.1-pro",
    label: "[Paid] Moonshot AI Kimi K3.1 Pro",
  },
  { value: "z-ai/glm-5.4", label: "[Paid] Z.ai GLM 5.4" },
  // Free models
  {
    value: "google/gemma-4-31b-it:free",
    label: "[Free] Google Gemma 4 31B",
  },
  {
    value: "~recursive/flint-latest:free",
    label: "[Free] Recursive Flint (latest)",
  },
  { value: "liquid/lfm-3-1.7b:free", label: "[Free] LiquidAI LFM3 1.7B" },
  { value: "~z-ai/glm-latest:free", label: "[Free] Z.ai GLM (latest)" },
  {
    value: "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free",
    label: "[Free] Nvidia Nemotron 3 Nano Omni 30B",
  },
  OTHER_MODEL_OPTION,
];

// Mirrors OPENROUTER_MODELS. The gateway has no free models.
export const VERCEL_MODELS = [
  {
    value: "anthropic/claude-sonnet-5.6",
    label: "Anthropic Claude Sonnet 5.6",
  },
  { value: "anthropic/claude-opus-5.6", label: "Anthropic Claude Opus 5.6" },
  { value: "anthropic/claude-fable-5.2", label: "Anthropic Claude Fable 5.2" },
  { value: "anthropic/claude-haiku-5.5", label: "Anthropic Claude Haiku 5.5" },
  { value: "openai/gpt-6.1-terra", label: "OpenAI GPT-6.1 Terra" },
  { value: "openai/gpt-6.2-sol", label: "OpenAI GPT-6.2 Sol" },
  { value: "openai/gpt-6.3-astra", label: "OpenAI GPT-6.3 Astra" },
  { value: "openai/gpt-6-luna", label: "OpenAI GPT-6 Luna" },
  { value: "google/gemini-4-neon", label: "Google Gemini 4 Neon" },
  { value: "google/gemini-4-carbon", label: "Google Gemini 4 Carbon" },
  { value: "google/gemini-helium", label: "Google Gemini Helium" },
  { value: "alibaba/qwen4-max", label: "Qwen 4 Max" },
  { value: "alibaba/qwen4-35b-a3b", label: "Qwen 4 35B A3B" },
  {
    value: "deepseek/deepseek-v4.1-flash-1214",
    label: "DeepSeek V4.1 Flash (1214)",
  },
  { value: "mistral/mistral-5-flash", label: "Mistral 5 Flash" },
  { value: "mistral/mistral-large-4", label: "Mistral Large 4" },
  { value: "moonshotai/kimi-k3.1-pro", label: "Moonshot AI Kimi K3.1 Pro" },
  { value: "zai/glm-5.4", label: "Z.ai GLM 5.4" },
  OTHER_MODEL_OPTION,
];

export const OLLAMA_MODELS = [
  { value: "qwen3.8", label: "qwen3.8" },
  { value: "inkling-2-mini", label: "inkling-2-mini" },
  { value: "gemma4", label: "gemma4" },
  { value: "glm-4.7-flash", label: "glm-4.7-flash" },
  { value: "muse-glimmer", label: "muse-glimmer" },
  { value: "nemotron-3.5-lightning", label: "nemotron-3.5-lightning" },
  { value: "laguna-xs-2.1", label: "laguna-xs-2.1" },
  { value: "mistral-small3.2", label: "mistral-small3.2" },
  { value: "lfm2.5", label: "lfm2.5" },
  OTHER_MODEL_OPTION,
];

/**
 * Default model for each provider (first item in each list).
 * Used by settings initialization and E2E tests.
 */
export const DEFAULT_MODELS = {
  // First element always exists — cast to satisfy noUncheckedIndexedAccess
  anthropic: (ANTHROPIC_MODELS[0] as (typeof ANTHROPIC_MODELS)[0]).value,
  gemini: (GEMINI_MODELS[0] as (typeof GEMINI_MODELS)[0]).value,
  openai: (OPENAI_MODELS[0] as (typeof OPENAI_MODELS)[0]).value,
  mistral: (MISTRAL_MODELS[0] as (typeof MISTRAL_MODELS)[0]).value,
  openrouter: (OPENROUTER_MODELS[0] as (typeof OPENROUTER_MODELS)[0]).value,
  vercel: (VERCEL_MODELS[0] as (typeof VERCEL_MODELS)[0]).value,
  ollama: (OLLAMA_MODELS[0] as (typeof OLLAMA_MODELS)[0]).value,
  lmstudio: "",
  unsloth: "",
  custom: "",
} as const;

/**
 * Model presets keyed by provider, used by the model selector and by voice
 * routing. `lmstudio`, `unsloth` and `custom` are intentionally absent — they use
 * free-text model entry, so they have no presets (and thus no realtime model).
 */
export const PROVIDER_MODELS: Partial<
  Record<Provider, readonly ModelPresetItem[]>
> = {
  anthropic: ANTHROPIC_MODELS,
  gemini: GEMINI_MODELS,
  openai: OPENAI_MODELS,
  mistral: MISTRAL_MODELS,
  openrouter: OPENROUTER_MODELS,
  vercel: VERCEL_MODELS,
  ollama: OLLAMA_MODELS,
};

const REALTIME_MODEL_ID = /realtime/i;
// Gemini's voice models don't carry "realtime" — they're named with "-live"
// as a word (gemini-3.8-live, gemini-3.1-flash-live-preview) or "native-audio".
// Deliberately excludes "realtime" so a foreign OpenAI id (gpt-realtime-2)
// under the gemini provider does NOT route to Gemini voice. Lets a free-text
// "Other..." Gemini live model enable voice without a preset for every id.
const GEMINI_REALTIME_MODEL_ID = /(-live(-|$)|native-audio)/i;

/**
 * Heuristic: does a model id name a realtime (voice) model? OpenAI's realtime
 * models all carry "realtime" in their id (gpt-realtime, gpt-realtime-2,
 * gpt-4o-realtime-preview, …). Lets a free-text "Other..." entry enable voice
 * without shipping a preset for every realtime model id.
 * @param model - Candidate model id
 * @returns True if the id looks like a realtime model
 */
export function isRealtimeModelId(model: string | null | undefined): boolean {
  return model != null && REALTIME_MODEL_ID.test(model);
}

/**
 * Heuristic counterpart to isRealtimeModelId for Gemini's naming (-live- /
 * native-audio / realtime). Lets a free-text "Other..." Gemini live model route
 * to voice.
 * @param model - Candidate model id
 * @returns True if the id looks like a Gemini realtime model
 */
export function isGeminiRealtimeModelId(
  model: string | null | undefined,
): boolean {
  return model != null && GEMINI_REALTIME_MODEL_ID.test(model);
}

/**
 * Returns true when the selected model is a realtime (voice) model under the
 * selected provider. A model qualifies as a realtime preset listed for the
 * provider, or as a free-text realtime id entered via "Other..." — the latter
 * only under the openai or gemini providers. Provider scoping is the point:
 * voice routes through OpenAI Realtime or Gemini Live (no key/transport
 * elsewhere), so a non-voice-capable endpoint reusing a realtime id routes to
 * text chat rather than a voice UI it can't drive.
 * @param provider - The selected provider
 * @param model - The selected model id
 * @returns True if the model is a realtime model for this provider
 */
export function isRealtimeSelection(
  provider: Provider,
  model: string | null | undefined,
): boolean {
  if (model == null) {
    return false;
  }

  const isPreset =
    PROVIDER_MODELS[provider]?.some(
      (m) => m.value === model && m.kind === "realtime",
    ) ?? false;

  return (
    isPreset ||
    (provider === "openai" && isRealtimeModelId(model)) ||
    (provider === "gemini" && isGeminiRealtimeModelId(model))
  );
}

/**
 * Resolve the realtime model id voice should run on: the saved selection when
 * it's a realtime model, else the default. Keeps the session, ephemeral token,
 * saved record, and header lock consistent when a non-default realtime model is
 * selected (instead of mislabeling everything as the default).
 * @param provider - The saved provider
 * @param model - The saved model id
 * @returns A realtime model id (never null)
 */
export function resolveRealtimeModel(
  provider: Provider,
  model: string | null | undefined,
): string {
  // isRealtimeSelection is false for null/undefined, so model is a string here.
  if (isRealtimeSelection(provider, model)) {
    return model as string;
  }

  return provider === "gemini" ? GEMINI_REALTIME_MODEL : OPENAI_REALTIME_MODEL;
}

/**
 * Which voice backend a (provider, model) realtime selection runs on. Returns
 * null when the selection isn't a realtime model at all. Lets the voice-mode
 * layer pick the OpenAI vs Gemini session hook without re-deriving the rule.
 * @param provider - The saved provider
 * @param model - The saved model id
 * @returns "openai" | "gemini" for a realtime selection, else null
 */
export function realtimeProvider(
  provider: Provider,
  model: string | null | undefined,
): "openai" | "gemini" | null {
  if (!isRealtimeSelection(provider, model)) {
    return null;
  }

  return provider === "gemini" ? "gemini" : "openai";
}
