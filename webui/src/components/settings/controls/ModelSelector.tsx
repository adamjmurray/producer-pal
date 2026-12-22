// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import { type LocalModel } from "#webui/chat/sdk/provider/local-model/local-model-catalog";
import { useLocalModels } from "#webui/hooks/settings/helpers/use-local-models";
import {
  OTHER_MODEL_OPTION,
  PROVIDER_MODELS,
} from "#webui/lib/constants/models";
import { compactNumber } from "#webui/lib/utils/compact-number";
import { type Provider } from "#webui/types/settings";

// Example model ids for wherever the model is typed: "Other..." or a text box.
const MODEL_PLACEHOLDERS: Record<Provider, string> = {
  anthropic: "e.g., claude-sonnet-5-5",
  gemini: "e.g., gemini-4-carbon",
  openai: "e.g., gpt-6-luna",
  mistral: "e.g., ministral-14b-latest",
  openrouter: "e.g., openai/gpt-6-luna",
  vercel: "e.g., openai/gpt-6-luna",
  ollama: "e.g., qwen3.8",
  lmstudio: "e.g., qwen/qwen3.8-27b",
  unsloth: "e.g., unsloth/Qwen4-35B-A3B-GGUF",
  custom: "e.g., openai/gpt-oss-120b",
};

export interface ModelSelectorProps {
  provider: Provider;
  model: string;
  setModel: (model: string) => void;
  /** URL setting of a local provider, whose server lists its models */
  baseUrl?: string | null;
  /** API key of a local provider whose model list needs one (Unsloth) */
  apiKey?: string;
}

/**
 * Model selection dropdown with provider-specific presets
 * @param {ModelSelectorProps} props - Component props
 * @param {Provider} props.provider - Current provider
 * @param {string} props.model - Current model
 * @param {(model: string) => void} props.setModel - Model setter callback
 * @param {string | null} [props.baseUrl] - Local provider's URL setting
 * @param {string} [props.apiKey] - Local provider's API key, if it needs one
 * @returns {JSX.Element} - React component
 */
export function ModelSelector({
  provider,
  model,
  setModel,
  baseUrl,
  apiKey,
}: ModelSelectorProps) {
  const localModels = useLocalModels(provider, baseUrl, apiKey);

  // A local server's own model list wins over the presets.
  const presetModels = useMemo(
    () =>
      localModels != null && localModels.length > 0
        ? [...localModels.map(localModelOption), OTHER_MODEL_OPTION]
        : (PROVIDER_MODELS[provider] ?? []),
    [provider, localModels],
  );

  // Track whether custom input is shown (for non-custom providers)
  const [showCustomInput, setShowCustomInput] = useState(() => {
    if (provider === "custom" || presetModels.length === 0) {
      return false;
    }

    // Check if current model matches any preset (excluding "OTHER")
    return !presetModels.some(
      (m) => m.value === model && m.value !== OTHER_MODEL_OPTION.value,
    );
  });

  const customInputRef = useRef<HTMLInputElement>(null);
  // Set only when the user picks "Other...". The input also opens when a model
  // list loads without the saved model, and that must not steal focus.
  const focusCustomInputRef = useRef(false);

  // What the user typed in the custom input. Typing through a preset name
  // (gpt-5 on the way to gpt-5-mini) must not close the input.
  const typedRef = useRef<{ provider: Provider; value: string } | null>(null);

  // Sync showCustomInput when model or provider changes. A model the user
  // typed stays in the custom input, even after switching providers away and back.
  useEffect(() => {
    if (
      typedRef.current?.provider === provider &&
      typedRef.current.value === model
    ) {
      setShowCustomInput(true);

      return;
    }

    if (provider === "custom" || presetModels.length === 0) {
      setShowCustomInput(false);

      return;
    }

    const isCustom = !presetModels.some(
      (m) => m.value === model && m.value !== OTHER_MODEL_OPTION.value,
    );

    setShowCustomInput(isCustom);
  }, [model, provider, presetModels]);

  useEffect(() => {
    if (focusCustomInputRef.current && showCustomInput) {
      customInputRef.current?.focus();
    }

    focusCustomInputRef.current = false;
  }, [showCustomInput]);

  // Free-form text for custom, and for LM Studio or Unsloth when the server
  // can't list
  if (
    provider === "custom" ||
    ((provider === "lmstudio" || provider === "unsloth") &&
      presetModels.length === 0)
  ) {
    return (
      <ModelTextInput
        model={model}
        setModel={setModel}
        placeholder={MODEL_PLACEHOLDERS[provider]}
      />
    );
  }

  // Provider-specific dropdowns
  const dropdownValue = showCustomInput ? OTHER_MODEL_OPTION.value : model;

  const handleDropdownChange = (value: string) => {
    if (value === OTHER_MODEL_OPTION.value) {
      focusCustomInputRef.current = true;
      setShowCustomInput(true);
      // Keep current model value - user will edit in text input
    } else {
      setShowCustomInput(false);
      setModel(value);
    }
  };

  return (
    <div>
      <label className="mb-2 block text-sm">Model</label>
      <select
        value={dropdownValue}
        onChange={(e) =>
          handleDropdownChange((e.target as HTMLSelectElement).value)
        }
        className="w-full rounded border border-zinc-300 bg-white px-3 py-2 dark:border-zinc-600 dark:bg-zinc-700"
        data-testid="model-select"
      >
        {presetModels.map(({ value, label }) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </select>

      {showCustomInput && (
        <input
          ref={customInputRef}
          type="text"
          value={model}
          onInput={(e) => {
            const value = (e.target as HTMLInputElement).value;

            typedRef.current = { provider, value };
            setModel(value);
          }}
          placeholder={MODEL_PLACEHOLDERS[provider]}
          className="mt-2 w-full rounded border border-zinc-300 bg-white px-3 py-2 dark:border-zinc-600 dark:bg-zinc-700"
        />
      )}
    </div>
  );
}

/**
 * Free-form model input, for providers with no list to pick from.
 * @param props - Component props
 * @param props.model - Current model
 * @param props.setModel - Model setter callback
 * @param props.placeholder - Example model id
 * @returns Input element
 */
function ModelTextInput({
  model,
  setModel,
  placeholder,
}: {
  model: string;
  setModel: (model: string) => void;
  placeholder: string;
}) {
  return (
    <div>
      <label className="mb-2 block text-sm">Model</label>
      <input
        type="text"
        value={model}
        onInput={(e) => setModel((e.target as HTMLInputElement).value)}
        placeholder={placeholder}
        className="w-full rounded border border-zinc-300 bg-white px-3 py-2 dark:border-zinc-600 dark:bg-zinc-700"
      />
    </div>
  );
}

/**
 * A dropdown option for a local model: its quantization and variants (LM
 * Studio), and whether it's loaded and at what context.
 * @param model - Local model
 * @returns Dropdown option
 */
function localModelOption(model: LocalModel): { value: string; label: string } {
  const notes = [
    model.quantization,
    model.variantCount == null ? undefined : `${model.variantCount} variants`,
    model.loaded ? "loaded" : undefined,
    model.loaded && model.contextLength != null
      ? `${compactNumber(model.contextLength)} context`
      : undefined,
  ].filter((note) => note != null);

  return {
    value: model.id,
    label: notes.length === 0 ? model.id : `${model.id} (${notes.join(", ")})`,
  };
}
