// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { type Session } from "@google/genai";
import { type Client } from "@modelcontextprotocol/sdk/client/index.js";
import { type RealtimeItem } from "@openai/agents/realtime";
import { useCallback, useEffect, useRef, useState } from "preact/hooks";
import { type GeminiVadSettings } from "#webui/hooks/settings/helpers/turn-detection-settings";
import {
  applyManualMute,
  endGeminiHalfDuplexMute,
} from "#webui/hooks/voice/gemini/gemini-half-duplex-mute";
import { createGeminiMcpTools } from "#webui/hooks/voice/gemini/gemini-mcp-tools";
import { buildGeminiMessageDeps } from "#webui/hooks/voice/gemini/gemini-message-handler";
import { type GeminiMicCapture } from "#webui/hooks/voice/gemini/gemini-mic-capture";
import { GeminiPcmPlayer } from "#webui/hooks/voice/gemini/gemini-pcm-player";
import { GeminiHistoryBuilder } from "#webui/hooks/voice/gemini/gemini-realtime-items";
import { fetchGeminiToken } from "#webui/hooks/voice/gemini/gemini-voice-token";
import { createGenAIClient } from "#webui/hooks/voice/gemini/gemini-client";
import {
  openResumableGeminiSession,
  type ResumeState,
} from "#webui/hooks/voice/gemini/gemini-resumable-session";
import {
  beginGeminiConnect,
  releaseGeminiSessionResources,
  releaseOwnedGeminiResources,
  seedGeminiContext,
  startGeminiMic,
} from "#webui/hooks/voice/gemini/gemini-session-resources";
import { connectFailureMessage } from "#webui/hooks/voice/helpers/response-failure";
import {
  type UseVoiceSessionReturn,
  type VoiceStatus,
} from "#webui/hooks/voice/use-voice-session";

export interface UseGeminiVoiceSessionParams {
  mcpUrl: string;
  /** URL of the /gemini-voice-token proxy endpoint. */
  voiceTokenUrl: string;
  geminiKey: string | null;
  /** Gemini Live model id for the session. */
  model: string;
  enabledTools?: Record<string, boolean>;
  /** Prebuilt Gemini voice name; locked at connect (applied on next Stop → Talk). */
  voice?: string;
  /** Output playback volume (live; applied to the GainNode immediately). */
  volume?: number;
  /** Gemini VAD/turn-detection settings; read at connect (next Stop → Talk). */
  turnDetection?: GeminiVadSettings;
  /** Locked voice language (ISO-639-1 code). Drives the system instruction and
   * the ASR transcription language; defaults to English. Read at connect (next
   * Stop → Talk). */
  language?: string;
}

/**
 * Gemini Live counterpart to useVoiceSession (OpenAI). Returns the identical
 * UseVoiceSessionReturn contract so use-voice-mode-state can drive either
 * backend interchangeably. Where the OpenAI hook leans on @openai/agents
 * (RealtimeSession owns audio, history, and the tool loop), this drives a raw
 * WebSocket: GeminiMicCapture streams 16 kHz PCM in, GeminiPcmPlayer schedules
 * 24 kHz PCM out gaplessly, GeminiHistoryBuilder synthesizes the transcript, and
 * the MCP tool loop is explicit. Reentrancy is guarded the same way (a
 * connecting flag plus a generation counter that a teardown bumps so a connect()
 * resumed after teardown bails instead of leaking a socket + mic). The Live API
 * caps a connection at ~10–15 min; session resumption (in
 * openResumableGeminiSession) reconnects with the server-issued handle on an
 * unexpected drop, keeping the mic/player/MCP/transcript so long chats survive.
 *
 * @param params - Hook parameters
 * @returns Voice session state and controls
 */
export function useGeminiVoiceSession(
  params: UseGeminiVoiceSessionParams,
): UseVoiceSessionReturn {
  const {
    mcpUrl,
    voiceTokenUrl,
    geminiKey,
    model,
    enabledTools,
    voice,
    volume,
    turnDetection,
    language,
  } = params;

  const sessionRef = useRef<Session | null>(null);
  const micRef = useRef<GeminiMicCapture | null>(null);
  const playerRef = useRef<GeminiPcmPlayer | null>(null);
  const mcpClientRef = useRef<Client | null>(null);
  const builderRef = useRef<GeminiHistoryBuilder | null>(null);
  const connectingRef = useRef(false);
  const connectGenRef = useRef(0);
  const intentionalCloseRef = useRef(false);
  const isMutedRef = useRef(false);
  // True while a half-duplex (barge-in disabled) response has the mic
  // auto-muted, so the next turn-end / interruption knows to lift it back to
  // the user's manual state.
  const autoMutedRef = useRef(false);
  // Resumption handle + consecutive failed-attempts counter, reset per Talk.
  const resumeRef = useRef<ResumeState>({ handle: null, attempts: 0 });
  // Per-session generation counter shared across the recursive
  // openResumableGeminiSession calls; lets a stale session's late onclose
  // recognize it's been replaced and bail before triggering another resume.
  const sessionGenRef = useRef(0);

  const [status, setStatus] = useState<VoiceStatus>("idle");
  const [error, setError] = useState<string | null>(null);
  const [history, setHistory] = useState<RealtimeItem[]>([]);
  const [isMuted, setIsMuted] = useState(false);
  const [assistantSpeaking, setAssistantSpeaking] = useState(false);
  const [assistantThinking, setAssistantThinking] = useState(false);
  const [activeVoice, setActiveVoice] = useState<string | null>(null);

  const cleanup = useCallback(async () => {
    intentionalCloseRef.current = true;
    await releaseGeminiSessionResources({
      sessionRef,
      mcpClientRef,
      micRef,
      playerRef,
      builderRef,
      connectingRef,
      connectGenRef,
    });

    setAssistantSpeaking(false);
    setAssistantThinking(false);
    setActiveVoice(null);
    setIsMuted(false);
    isMutedRef.current = false;
    autoMutedRef.current = false;
  }, []);

  const connect = useCallback(
    async (initialHistory?: RealtimeItem[]) => {
      // connectingRef alone guards reentrancy: it's set true here and only
      // cleared by cleanup() (disconnect/error), so it stays true while
      // connected too. Deliberately NOT reading sessionRef.current here —
      // reading it before the awaits and assigning it after would trip the
      // require-atomic-updates rule (which the OpenAI hook suppresses; we avoid
      // needing a suppression instead).
      if (connectingRef.current) {
        return;
      }

      if (!geminiKey) {
        setStatus("error");
        setError(
          "Configure your Gemini API key in the chat UI settings first.",
        );

        return;
      }

      connectingRef.current = true;
      // A stale connect releases only what it made itself; cleanup() would
      // tear down the newer connect's refs and bump the generation again.
      const { stale, owned } = beginGeminiConnect(connectGenRef);

      intentionalCloseRef.current = false;
      resumeRef.current = { handle: null, attempts: 0 };
      setStatus("connecting");
      setError(null);
      setHistory([]);
      const builder = new GeminiHistoryBuilder();

      builderRef.current = builder;

      try {
        const { functionDeclarations, executeTool, mcpClient } =
          await createGeminiMcpTools(mcpUrl, enabledTools);

        owned.mcpClient = mcpClient;

        if (stale()) {
          return await releaseOwnedGeminiResources(owned);
        }

        mcpClientRef.current = mcpClient;
        owned.mcpClient = undefined; // teardown closes it via the ref now

        const credential = await fetchGeminiToken(
          voiceTokenUrl,
          geminiKey,
          model,
        );

        if (stale()) {
          return await releaseOwnedGeminiResources(owned);
        }

        const player = new GeminiPcmPlayer();

        owned.player = player;

        player.setVolume(volume ?? 1);
        // Assign BEFORE the await: a teardown that races resume() must be able
        // to see this player and close its AudioContext. Browsers cap at ~4–6
        // contexts and an orphan would also keep the tab alive across HMR.
        playerRef.current = player;
        await player.resume();

        if (stale()) {
          return await releaseOwnedGeminiResources(owned);
        }

        // turn-detection is fixed for the session (changes apply on the next
        // Stop → Talk), so the half-duplex flag is too — mirrors the OpenAI hook.
        const deps = buildGeminiMessageDeps({
          builder,
          builderRef,
          player,
          getSession: () => sessionRef.current,
          executeTool,
          setHistory,
          setAssistantSpeaking,
          setAssistantThinking,
          setError,
          setResumeHandle: (handle: string) => {
            resumeRef.current.handle = handle;
          },
          halfDuplex: turnDetection?.interruptResponse === false,
          getMic: () => micRef.current,
          autoMutedRef,
          isMutedRef,
        });

        const handleDrop = (message: string): void => {
          if (intentionalCloseRef.current) {
            return;
          }

          void cleanup().then(() => {
            setStatus("error");
            setError(message);
          });
        };

        const ai = createGenAIClient(credential);

        const session = await openResumableGeminiSession({
          ai,
          model,
          voice,
          vad: turnDetection,
          language,
          functionDeclarations,
          deps,
          resumeRef,
          sessionGenRef,
          isStale: stale,
          isIntentionalClose: () => intentionalCloseRef.current,
          onSession: (s) => {
            sessionRef.current = s;
            // intentionalCloseRef tracks active user intent; the per-session
            // sentinel (sessionGenRef) governs stale callbacks. Clearing it
            // here keeps the flag from carrying a stale "true" across a
            // successful resume (it can only be true here if a prior failed
            // resume set it, but the next resume succeeds).
            intentionalCloseRef.current = false;
          },
          onDrop: handleDrop,
        });

        owned.session = session;

        if (stale()) {
          return await releaseOwnedGeminiResources(owned);
        }

        sessionRef.current = session;

        const mic = await startGeminiMic(micRef, sessionRef, isMutedRef);

        owned.mic = mic;

        // If teardown ran during mic.start(), it stopped a partial mic and
        // didn't see the resources mic.start() set up afterward. Stop the
        // orphan too.
        if (stale()) {
          return await releaseOwnedGeminiResources(owned);
        }

        seedGeminiContext(session, initialHistory);
        setActiveVoice(voice ?? null);
        setStatus("connected");
      } catch (err) {
        // A superseded connect's failure (often caused by the teardown itself)
        // must not overwrite the user's state.
        if (stale()) {
          return await releaseOwnedGeminiResources(owned);
        }

        setStatus("error");
        setError(connectFailureMessage(err));
        await cleanup();
      }
    },
    [
      mcpUrl,
      voiceTokenUrl,
      geminiKey,
      model,
      enabledTools,
      voice,
      volume,
      turnDetection,
      language,
      cleanup,
    ],
  );

  const disconnect = useCallback(async () => {
    setStatus("disconnecting");
    await cleanup();
    setStatus("idle");
  }, [cleanup]);

  const toggleMute = useCallback(async () => {
    if (applyManualMute(micRef.current, !isMuted, isMutedRef, autoMutedRef)) {
      setIsMuted(!isMuted);
    }
  }, [isMuted]);

  // Manual interrupt: flush local playback and close the open model turn. (Gemini
  // also auto-interrupts on barge-in via server VAD; this is the explicit button.)
  const interrupt = useCallback(() => {
    playerRef.current?.flush();

    if (builderRef.current) {
      builderRef.current.completeTurn();
      setHistory(builderRef.current.toRealtimeItems());
    }

    // Lift the half-duplex auto-mute. Gemini Live has no local cancel, so under
    // NO_INTERRUPTION the server keeps streaming and the mic stays auto-muted
    // until the next turnComplete/interrupted — seconds of a stuck mic while the
    // indicator shows unmuted. turnComplete/interrupted normally lift it; the
    // manual button must too. No-op when not auto-muted.
    endGeminiHalfDuplexMute(micRef.current, autoMutedRef, isMutedRef);

    setAssistantSpeaking(false);
  }, []);

  // Gemini responds automatically and has no OpenAI-style rate-limit retry, so
  // this just clears any error banner to satisfy the shared contract.
  const retryResponse = useCallback(() => setError(null), []);

  const resetHistory = useCallback(() => {
    // Mutate in place rather than replace: handleGeminiToolCall closes over the
    // builder, and replacing the ref would route in-flight tool output to an
    // orphan that publishHistory's identity check drops, hiding it from the UI.
    builderRef.current?.reset();
    setHistory([]);
  }, []);

  useEffect(() => {
    playerRef.current?.setVolume(volume ?? 1);
  }, [volume]);

  useEffect(() => () => void cleanup(), [cleanup]);

  return {
    status,
    error,
    history,
    isMuted,
    assistantSpeaking,
    assistantThinking,
    rateLimitedUntil: null,
    // Gemini has no rate-limit auto-retry path, so it never reaches the cap.
    autoRetryExhausted: false,
    connect,
    disconnect,
    toggleMute,
    interrupt,
    retryResponse,
    resetHistory,
    activeVoice,
  };
}
