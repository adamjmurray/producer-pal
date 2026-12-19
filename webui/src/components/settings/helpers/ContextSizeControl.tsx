// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { useState } from "preact/hooks";
import { type Provider } from "#webui/types/settings";
import { type LocalProvider } from "#webui/chat/sdk/provider/local-model/local-model-catalog";
import { useContextSize } from "#webui/hooks/settings/helpers/use-context-size";
import { useContextSizeInfo } from "#webui/hooks/settings/helpers/use-context-size-info";
import { Tooltip } from "#webui/components/settings/controls/Tooltip";

interface ContextSizeControlProps {
  provider: Provider;
  model: string;
  baseUrl: string | null | undefined;
  /** Applied context sizes of the provider, by model */
  contextLengths: Record<string, number> | undefined;
  setContextLength?: (model: string, tokens: number | undefined) => void;
}

const BUTTON =
  "rounded border border-zinc-300 bg-white px-3 py-2 text-sm hover:bg-zinc-50 disabled:opacity-60 dark:border-zinc-600 dark:bg-zinc-700 dark:hover:bg-zinc-600";

const TOOLTIP: Record<LocalProvider, string> = {
  lmstudio:
    "How many tokens of conversation the model holds. Applying loads the model at that size; if it is loaded at another size, it is reloaded after you confirm. Empty leaves the model as LM Studio has it.",
  ollama:
    "How many tokens of conversation the model holds. Applying makes a copy of the model at that size (no download; it shares the model's files), and new conversations chat with the copy. Empty uses the model as it is.",
};

/**
 * Context size setting of a local provider's model, or nothing for any other
 * provider. Another model starts over with its own size.
 * @param props - Component props
 * @param props.provider - Selected provider
 * @param props.model - Selected model
 * @param props.baseUrl - The provider's URL setting
 * @param props.contextLengths - Applied context sizes, by model
 * @param props.setContextLength - Records an applied context size
 * @returns Context size control, or null
 */
export function ContextSizeControl({
  provider,
  model,
  baseUrl,
  contextLengths,
  setContextLength,
}: ContextSizeControlProps) {
  if (
    (provider !== "lmstudio" && provider !== "ollama") ||
    setContextLength == null ||
    model === ""
  ) {
    return null;
  }

  return (
    <ContextSizeBox
      key={`${provider} ${model}`}
      provider={provider}
      model={model}
      baseUrl={baseUrl}
      applied={contextLengths?.[model]}
      setContextLength={setContextLength}
    />
  );
}

interface ContextSizeBoxProps {
  provider: LocalProvider;
  model: string;
  baseUrl: string | null | undefined;
  applied: number | undefined;
  setContextLength: (model: string, tokens: number | undefined) => void;
}

function ContextSizeBox({
  provider,
  model,
  baseUrl,
  applied,
  setContextLength,
}: ContextSizeBoxProps) {
  const url = baseUrl ?? undefined;
  const [typed, setTyped] = useState(applied?.toString() ?? "");
  const { phase, apply, confirm, cancel } = useContextSize(
    provider,
    url,
    model,
    setContextLength,
  );
  const { max, loadedAt } = useContextSizeInfo(provider, url, model, applied);
  const busy = phase.step === "checking" || phase.step === "working";

  return (
    <div data-testid="context-size">
      <div className="mb-2 flex items-center gap-2">
        <label htmlFor="context-size-input" className="text-sm">
          Context size (tokens)
        </label>
        <Tooltip text={TOOLTIP[provider]} />
      </div>
      {/* Read the box at submit: a click right after typing can beat the re-render. */}
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          apply(
            (e.currentTarget.elements.namedItem("size") as HTMLInputElement)
              .value,
          );
        }}
      >
        <input
          id="context-size-input"
          name="size"
          type="text"
          inputMode="numeric"
          value={typed}
          disabled={busy || phase.step === "confirm"}
          onInput={(e) => setTyped((e.target as HTMLInputElement).value)}
          placeholder="Server default"
          className="min-w-0 flex-1 rounded border border-zinc-300 bg-white px-3 py-2 disabled:opacity-60 dark:border-zinc-600 dark:bg-zinc-700"
        />
        <button
          type="submit"
          disabled={busy || phase.step === "confirm"}
          className={BUTTON}
          data-testid="context-size-apply"
        >
          Apply
        </button>
      </form>
      <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-300">
        {hint(max, loadedAt)}
      </p>
      <Status phase={phase} onConfirm={confirm} onCancel={cancel} />
    </div>
  );
}

function hint(max: number | undefined, loadedAt: number | undefined): string {
  const parts = [
    max != null ? `Max ${max.toLocaleString("en")}.` : "",
    loadedAt != null ? `Loaded at ${loadedAt.toLocaleString("en")}.` : "",
  ].filter(Boolean);

  return parts.length > 0
    ? parts.join(" ")
    : "Empty uses the server's own size.";
}

function Status({
  phase,
  onConfirm,
  onCancel,
}: {
  phase: ReturnType<typeof useContextSize>["phase"];
  onConfirm: () => void;
  onCancel: () => void;
}) {
  if (phase.step === "idle") {
    return null;
  }

  if (phase.step === "confirm") {
    return (
      <div
        className="mt-2 rounded border border-amber-400 bg-amber-50 p-3 text-sm dark:border-amber-500 dark:bg-amber-950"
        role="alertdialog"
        aria-label="Confirm reload"
        data-testid="context-size-confirm"
      >
        <p>{phase.text}</p>
        <div className="mt-2 flex gap-2">
          <button
            type="button"
            onClick={onConfirm}
            className={BUTTON}
            data-testid="context-size-confirm-yes"
          >
            Reload
          </button>
          <button
            type="button"
            onClick={onCancel}
            className={BUTTON}
            data-testid="context-size-confirm-no"
          >
            Cancel
          </button>
        </div>
      </div>
    );
  }

  const text =
    phase.step === "checking" ? "Checking the server..." : phase.text;
  const isError = phase.step === "error";

  return (
    <p
      role={isError ? "alert" : "status"}
      className={`mt-2 text-sm ${isError ? "text-red-600 dark:text-red-400" : "text-zinc-700 dark:text-zinc-200"}`}
      data-testid={`context-size-${phase.step}`}
    >
      {text}
    </p>
  );
}
