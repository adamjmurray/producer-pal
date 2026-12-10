// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { useEffect, useState } from "preact/hooks";
import {
  fetchLocalModels,
  isModelListProvider,
  type LocalModel,
  type ModelListProvider,
} from "#webui/chat/sdk/provider/local-model/local-model-catalog";
import { type Provider } from "#webui/types/settings";

/** Wait this long after the URL stops changing before asking the server. */
export const LOCAL_MODELS_DEBOUNCE_MS = 400;

// Requests in flight, so the model and thinking pickers asking at once share
// one. Dropped when they settle: the next ask fetches again.
const inFlight = new Map<string, Promise<LocalModel[] | undefined>>();

// Pickers on screen at once, told to read again after the server changed.
const refreshers = new Set<() => void>();

/**
 * Make every model list on screen read its server again, after something
 * changed what it holds (a model loaded, a copy made).
 */
export function notifyLocalModelsChanged(): void {
  for (const refresh of refreshers) {
    refresh();
  }
}

/**
 * The models a local provider's server has downloaded, fetched when the
 * provider, its URL or its key changes, or after
 * {@link notifyLocalModelsChanged}.
 * @param provider - Current provider
 * @param baseUrl - The provider's URL setting
 * @param apiKey - The provider's API key; Unsloth's list needs one
 * @returns The models, or undefined for a non-local provider, while loading,
 *   or when the server can't be read
 */
export function useLocalModels(
  provider: Provider,
  baseUrl: string | null | undefined,
  apiKey = "",
): LocalModel[] | undefined {
  const url = baseUrl ?? undefined;
  // Unsloth refuses a list without its key: don't ask until there is one.
  const key = provider === "unsloth" ? apiKey : "";
  // Tagged with what it was fetched for, so the render right after a provider
  // or URL change never shows the previous server's list.
  const [fetched, setFetched] = useState<FetchedModels | undefined>();
  const [refreshes, setRefreshes] = useState(0);

  useEffect(() => {
    const refresh = () => setRefreshes((count) => count + 1);

    refreshers.add(refresh);

    return () => {
      refreshers.delete(refresh);
    };
  }, []);

  useEffect(() => {
    if (
      !isModelListProvider(provider) ||
      (provider === "unsloth" && key === "")
    ) {
      return undefined;
    }

    let current = true;
    const timer = setTimeout(() => {
      void fetchShared(provider, url, key).then((models) => {
        if (current) {
          setFetched({ provider, url, key, models });
        }
      });
    }, LOCAL_MODELS_DEBOUNCE_MS);

    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [provider, url, key, refreshes]);

  return fetched?.provider === provider &&
    fetched.url === url &&
    fetched.key === key
    ? fetched.models
    : undefined;
}

function fetchShared(
  provider: ModelListProvider,
  url: string | undefined,
  apiKey: string,
): Promise<LocalModel[] | undefined> {
  const key = `${provider} ${url ?? ""} ${apiKey}`;
  let request = inFlight.get(key);

  if (request == null) {
    request = fetchLocalModels(provider, url, apiKey).finally(() => {
      inFlight.delete(key);
    });
    inFlight.set(key, request);
  }

  return request;
}

interface FetchedModels {
  provider: Provider;
  url: string | undefined;
  key: string;
  models: LocalModel[] | undefined;
}
