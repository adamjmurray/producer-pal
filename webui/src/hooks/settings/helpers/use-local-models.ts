// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { useEffect, useState } from "preact/hooks";
import {
  fetchLocalModels,
  type LocalModel,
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
 * provider or its URL changes, or after {@link notifyLocalModelsChanged}.
 * @param provider - Current provider
 * @param baseUrl - The provider's URL setting
 * @returns The models, or undefined for a non-local provider, while loading,
 *   or when the server can't be read
 */
export function useLocalModels(
  provider: Provider,
  baseUrl: string | null | undefined,
): LocalModel[] | undefined {
  const url = baseUrl ?? undefined;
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
    if (provider !== "lmstudio" && provider !== "ollama") {
      return undefined;
    }

    let current = true;
    const timer = setTimeout(() => {
      void fetchShared(provider, url).then((models) => {
        if (current) {
          setFetched({ provider, url, models });
        }
      });
    }, LOCAL_MODELS_DEBOUNCE_MS);

    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [provider, url, refreshes]);

  return fetched?.provider === provider && fetched.url === url
    ? fetched.models
    : undefined;
}

function fetchShared(
  provider: "lmstudio" | "ollama",
  url: string | undefined,
): Promise<LocalModel[] | undefined> {
  const key = `${provider} ${url ?? ""}`;
  let request = inFlight.get(key);

  if (request == null) {
    request = fetchLocalModels(provider, url).finally(() => {
      inFlight.delete(key);
    });
    inFlight.set(key, request);
  }

  return request;
}

interface FetchedModels {
  provider: Provider;
  url: string | undefined;
  models: LocalModel[] | undefined;
}
