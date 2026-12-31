// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { useCallback, useEffect, useRef, useState } from "preact/hooks";
import {
  DEFAULT_NOTATION,
  isNotation,
  type Notation,
} from "#src/shared/notation";
import { useAbortableLoad } from "#webui/hooks/connection/use-abortable-load";
import { type McpStatus } from "#webui/hooks/connection/use-mcp-connection";
import { getConfigUrl } from "#webui/utils/mcp-url";
import { type ProducerPalConfig } from "#src/shared/config";

export interface UseRemoteConfigReturn {
  serverSmallModelMode: boolean;
  serverLiveApiEnabled: boolean;
  serverLiveApiForcedOn: boolean;
  serverSampleAudioEnabled: boolean;
  /**
   * Null until the first `/config` attempt has produced an answer. Unlike the
   * booleans above, a provisional default here is not harmless: a new
   * conversation locks the notation it sees at its first send, so seeding a
   * guess would lock the wrong grammar for that conversation's whole life.
   * Null keeps the value honestly unknown so consumers can wait for it.
   */
  serverNotation: Notation | null;
  postSmallModelMode: (enabled: boolean) => void;
  postLiveApiEnabled: (enabled: boolean) => Promise<void>;
  postSampleAudioEnabled: (enabled: boolean) => Promise<void>;
  postNotation: (notation: Notation) => void;
}

/**
 * Hook for reading remote config from the MCP server and posting updates.
 * Fetches the server's smallModelMode, liveApiEnabled, and notation on mount,
 * MCP reconnection, and window focus (the focus refetch picks up device-side
 * Setup-tab changes when the user returns to the chat UI window).
 * Provides POST functions for syncing local changes to the server on save.
 *
 * `serverSmallModelMode` starts at a provisional `false` and is simply corrected
 * when the fetch lands. `serverNotation` cannot do that — see its doc on
 * {@link UseRemoteConfigReturn} — so it starts null and stays null until an
 * answer arrives, a failure resolves it to the default, or a POST sets it.
 *
 * `serverLiveApiEnabled` is provisional in the same way, but it is NOT harmless:
 * it is stamped into the toolset a new conversation locks at its first send (see
 * withLiveApiTool), so a turn fired inside the fetch window would pin the tool
 * off for that conversation's whole life on a device that has it on — the same
 * invisible, permanent failure as the notation case. It is safe only because it
 * rides this same GET as `serverNotation`, which useFirstSendGate waits for. If
 * that wait is ever relaxed, this needs its own known-flag.
 *
 * @param {McpStatus} mcpStatus - Current MCP connection status
 * @returns {UseRemoteConfigReturn} Server config values and POST functions
 */
export function useRemoteConfig(mcpStatus: McpStatus): UseRemoteConfigReturn {
  const [serverSmallModelMode, setServerSmallModelMode] = useState(false);
  const [serverLiveApiEnabled, setServerLiveApiEnabled] = useState(false);
  const [serverLiveApiForcedOn, setServerLiveApiForcedOn] = useState(false);
  const [serverSampleAudioEnabled, setServerSampleAudioEnabled] =
    useState(false);
  const [serverNotation, setServerNotation] = useState<Notation | null>(null);
  // Two counters coordinate overlapping config ops. configSeqRef hands every
  // GET and POST a token at initiation; latestConfigSeqRef holds the token of
  // whichever op OWNS the displayed state. A POST claims ownership at once (it
  // sets state optimistically); a GET claims it only when it applies a
  // response, so an aborted or non-OK GET can neither suppress a POST's revert
  // nor clobber fresher state.
  const configSeqRef = useRef(0);
  const latestConfigSeqRef = useRef(0);

  const fetchConfig = useCallback(async (signal?: AbortSignal) => {
    const seq = ++configSeqRef.current;

    try {
      const response = await fetch(getConfigUrl(), { signal });

      if (response.ok) {
        const config = (await response.json()) as Partial<
          Pick<
            ProducerPalConfig,
            | "smallModelMode"
            | "liveApiEnabled"
            | "liveApiForcedOn"
            | "sampleAudioEnabled"
          >
        > & { notation?: unknown };

        // Drop a response a newer operation already owns, and otherwise claim
        // ownership at apply time (not call time) so a GET that never applies
        // can't supersede an in-flight POST's revert.
        if (seq < latestConfigSeqRef.current) {
          return;
        }

        latestConfigSeqRef.current = seq;

        setServerSmallModelMode(Boolean(config.smallModelMode));
        setServerLiveApiEnabled(Boolean(config.liveApiEnabled));
        setServerLiveApiForcedOn(Boolean(config.liveApiForcedOn));
        setServerSampleAudioEnabled(Boolean(config.sampleAudioEnabled));
        setServerNotation(
          isNotation(config.notation) ? config.notation : DEFAULT_NOTATION,
        );

        return;
      }
    } catch {
      // Server not available or request aborted; fall through.
    }

    // No usable config came back (non-OK response or a network error). An abort
    // is not an answer — it means we tore down or superseded the request, and a
    // later attempt may still land — but a genuine failure has to resolve the
    // notation, or a consumer waiting on it would wait forever for a server
    // that is never going to reply. Functional update so this only fills in a
    // still-unknown value and can't clobber one a successful fetch or a POST
    // already established.
    if (!signal?.aborted) {
      setServerNotation((prev) => prev ?? DEFAULT_NOTATION);
    }
  }, []);

  // Fetch on mount
  useAbortableLoad(fetchConfig);

  // Re-fetch when MCP connection succeeds (handles server restart)
  const fetchOnConnect = useCallback(
    async (signal: AbortSignal) => {
      if (mcpStatus === "connected") {
        await fetchConfig(signal);
      }
    },
    [mcpStatus, fetchConfig],
  );

  useAbortableLoad(fetchOnConnect);

  // Re-fetch when window gains focus (syncs with Max device changes)
  useEffect(() => {
    let controller: AbortController | undefined;

    const handleFocus = () => {
      // Abort any prior focus refetch still in flight before starting a new one,
      // so rapid refocus doesn't leak controllers (cleanup only aborts the last).
      controller?.abort();
      controller = new AbortController();
      void fetchConfig(controller.signal);
    };

    window.addEventListener("focus", handleFocus);

    return () => {
      controller?.abort();
      window.removeEventListener("focus", handleFocus);
    };
  }, [fetchConfig]);

  // Show the new value first, then send it: a POST claims ownership the moment
  // it is issued, so the revert below knows whether it still owns the state.
  const postField = useCallback(
    <T extends string | boolean>(
      field: string,
      value: T,
      show: (value: T) => void,
    ): Promise<void> => {
      show(value);
      const seq = ++configSeqRef.current;

      latestConfigSeqRef.current = seq;

      return postConfigField(
        field,
        value,
        fetchConfig,
        seq,
        latestConfigSeqRef,
      );
    },
    [fetchConfig],
  );

  const postSmallModelMode = useCallback(
    (enabled: boolean) => {
      void postField("smallModelMode", enabled, setServerSmallModelMode);
    },
    [postField],
  );

  const postLiveApiEnabled = useCallback(
    async (enabled: boolean) => {
      await postField("liveApiEnabled", enabled, setServerLiveApiEnabled);
    },
    [postField],
  );

  const postSampleAudioEnabled = useCallback(
    async (enabled: boolean) => {
      await postField(
        "sampleAudioEnabled",
        enabled,
        setServerSampleAudioEnabled,
      );
    },
    [postField],
  );

  const postNotation = useCallback(
    (notation: Notation) => {
      void postField("notation", notation, setServerNotation);
    },
    [postField],
  );

  return {
    serverSmallModelMode,
    serverLiveApiEnabled,
    serverLiveApiForcedOn,
    serverSampleAudioEnabled,
    serverNotation,
    postSmallModelMode,
    postLiveApiEnabled,
    postSampleAudioEnabled,
    postNotation,
  };
}

/**
 * POST one config field and, on failure, refetch /config to revert the caller's
 * optimistic update. A non-OK response is treated like a network error, and
 * both are only logged — the chat UI has no toast surface yet.
 *
 * The revert is skipped when a newer op has taken ownership past `seq`: that op
 * owns the state now, and this refetch would race it back to stale values.
 *
 * @param field - Config field name
 * @param value - New value
 * @param refetch - Function to re-read authoritative server state
 * @param seq - This POST's sequence number, captured at initiation
 * @param latestSeqRef - Ref holding the hook's latest sequence number
 * @param latestSeqRef.current - Most recently issued config-op sequence number
 */
async function postConfigField(
  field: string,
  value: string | boolean,
  refetch: (signal?: AbortSignal) => Promise<void>,
  seq: number,
  latestSeqRef: { current: number },
): Promise<void> {
  try {
    const response = await fetch(getConfigUrl(), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ [field]: value }),
    });

    if (!response.ok) {
      const latest = seq === latestSeqRef.current;

      console.error(
        `POST /config (${field}) returned ${response.status}${latest ? "; reverting" : "; skipping revert (newer request in flight)"}`,
      );

      if (latest) {
        await refetch();
      }
    }
  } catch (err) {
    const latest = seq === latestSeqRef.current;

    console.error(
      `POST /config (${field}) failed${latest ? "" : " (skipping revert; newer request in flight)"}:`,
      err,
    );

    if (latest) {
      await refetch();
    }
  }
}
