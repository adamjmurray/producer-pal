// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "preact/hooks";
import { type ModeAppProps } from "#webui/components/mode-context";
import { chatModelId } from "#webui/chat/sdk/provider/local-model/context-size/chat-model-id";
import { chatAdapter } from "#webui/hooks/chat/adapter";
import { useChatModeReporting } from "#webui/hooks/chat/helpers/use-chat-mode-reporting";
import { useConversationHandlers } from "#webui/hooks/chat/helpers/conversations/use-conversation-handlers";
import { useConversationLock } from "#webui/hooks/chat/helpers/conversations/use-conversation-lock";
import { useConversationPanelState } from "#webui/hooks/chat/helpers/conversations/use-conversation-panel-state";
import { useStreamEndAutosave } from "#webui/hooks/chat/helpers/conversations/use-stream-end-autosave";
import { useChat } from "#webui/hooks/chat/use-chat";
import { type PendingFork } from "#webui/hooks/chat/use-chat-types";
import { useConversationTransfer } from "#webui/hooks/chat/use-conversation-transfer";
import { useConversations } from "#webui/hooks/chat/use-conversations";
import { type McpTool } from "#webui/hooks/connection/use-mcp-connection";
import { type UseRemoteConfigReturn } from "#webui/hooks/connection/use-remote-config";
import { useSyncSmallModelMode } from "#webui/hooks/connection/use-sync-small-model-mode";
import { useSystemPrompt } from "#webui/hooks/context/use-system-prompt";
import {
  resolveSubagentPreset,
  SUBAGENT_PRESET_PARAM,
} from "#webui/hooks/settings/presets/preset-extra-params";
import {
  loadPresets,
  PRESETS_STORAGE_KEY,
} from "#webui/hooks/settings/presets/preset-storage";
import { useFirstSendGate } from "#webui/hooks/use-first-send-gate";
import { useClearViewingModeOnReset } from "#webui/hooks/view-state/use-clear-viewing-mode-on-reset";
import { resolveSystemInstruction } from "#webui/lib/config";
import { importedPromptDiffers } from "#webui/lib/conversations/imported-system-prompt";
import {
  type BranchNavState,
  type BranchPoint,
  computeBranchPoints,
} from "#webui/lib/conversation-branches";
import { listAllConversationSummaries } from "#webui/lib/conversation-db";
import { withLiveApiTool } from "#webui/lib/utils/enabled-tools";
import { type Provider } from "#webui/types/settings";
import { getBaseUrl, resolveProviderApiKey } from "#webui/utils/provider-url";

/** What chat mode needs on top of the props every mode gets. */
export interface ChatModeProps {
  mcpError: string | null;
  mcpTools?: McpTool[] | null;
  checkMcpConnection: () => Promise<void>;
  remoteConfig: UseRemoteConfigReturn;
}

/** Everything ChatApp holds, minus the modal openers it keeps to itself. */
export type UseChatModeStateParams = Omit<
  ModeAppProps,
  | "onOpenSettings"
  | "onOpenToolsSettings"
  | "onOpenConnectionSettings"
  | "onOpenInstallationSettings"
  | "onOpenContext"
  | "onOpenInstructions"
> &
  ChatModeProps;

/**
 * Composes the chat-mode hook graph (chat, conversation manager, transfer,
 * panel state) and reports the active session's lock + delete handlers up to
 * App via setModeContext. Pulled out of ChatApp purely so ChatApp's main
 * function stays under the size limit.
 *
 * @param params - Chat-mode hook inputs
 * @returns Chat state + handlers ready for ChatScreen
 */
export function useChatModeState(params: UseChatModeStateParams) {
  const {
    settings,
    display,
    viewState,
    setViewState,
    mcpStatus,
    mcpError,
    checkMcpConnection,
    remoteConfig,
    totalToolsCount,
    enabledToolsCount,
    defaultToolsCount,
    enabledToolsDiverge,
    onForeignRecord,
    clearViewingMode,
    setModeContext,
    undoDelete,
  } = params;

  const autoSaveRef = useRef<(() => void) | null>(null);
  // Bridges the fork action (in useChat) to the conversation save (in
  // useConversations): set right before a forked turn streams, consumed by the
  // next save to branch the record instead of overwriting it.
  const pendingForkRef = useRef<PendingFork | null>(null);

  // The user's custom system prompt (~/.producer-pal/system-prompt.md). When
  // non-empty it fully replaces the built-in instruction for each new
  // conversation (locked at client init; see the adapter). Editing it in the
  // Instructions tab converges here via useDoc's focus/poll refresh.
  const systemPromptDoc = useSystemPrompt();
  const systemInstructionOverride =
    systemPromptDoc.status.kind === "ready"
      ? systemPromptDoc.status.content
      : "";
  // The instruction actually in effect (override or built-in): sent by the
  // adapter, snapshotted onto saved records, and shown in the transcript notice.
  const effectiveSystemInstruction = resolveSystemInstruction(
    systemInstructionOverride,
  );

  const baseUrl = getBaseUrl(settings.provider, settings.baseUrl);
  const resolvedApiKey = resolveProviderApiKey(
    settings.provider,
    settings.apiKey,
    settings.baseUrl,
  );

  // Resolve a provider's connection (key + base URL) from current settings.
  // useChat calls this at client-init time with the conversation's *locked*
  // provider so a restored conversation reconnects with the current credentials
  // for its own provider — not whichever provider is selected right now. For the
  // active provider it returns the same values as the new-conversation path.
  const { getProviderConnection } = settings;
  const resolveConnection = useCallback(
    (targetProvider: Provider): { apiKey: string; baseUrl?: string } => {
      const conn = getProviderConnection(targetProvider);

      return {
        apiKey: resolveProviderApiKey(
          targetProvider,
          conn.apiKey,
          conn.baseUrl,
        ),
        baseUrl: getBaseUrl(targetProvider, conn.baseUrl),
      };
    },
    [getProviderConnection],
  );

  // Resolve the chosen "Subagent preset". Read the presets blob fresh
  // each render (a usePresets snapshot would go stale — presets are edited in a
  // separate hook instance), but key the actual parse/validate/resolve off that
  // blob so it only recomputes when the presets or the selection change:
  // useChatModeState re-renders per streamed token, so this avoids a JSON.parse +
  // validation + allocation on every chunk. Undefined = inherit; the adapter
  // turns it into the worker override.
  const presetsBlob = localStorage.getItem(PRESETS_STORAGE_KEY);
  const subagentPreset = useMemo(
    () =>
      resolveSubagentPreset(
        settings.subagentPresetId,
        presetsBlob ? loadPresets() : [],
        resolveConnection,
      ),
    [presetsBlob, settings.subagentPresetId, resolveConnection],
  );

  // The Direct Live API tool has no entry in the Tools-tab map — its checkbox
  // drives the device-global flag instead — so stamp the flag in before the
  // toolset is pinned, or it would be the one tool that follows the device
  // rather than the conversation. See withLiveApiTool.
  const enabledTools = useMemo(
    () =>
      withLiveApiTool(settings.enabledTools, remoteConfig.serverLiveApiEnabled),
    [settings.enabledTools, remoteConfig.serverLiveApiEnabled],
  );

  const aiSdkChat = useChat({
    provider: settings.provider,
    apiKey: resolvedApiKey,
    model: chatModelId(
      settings.provider,
      settings.model,
      settings.contextLengths,
    ),
    thinking: settings.thinking,
    enabledTools,
    mcpStatus,
    mcpError,
    checkMcpConnection,
    resolveConnection,
    adapter: chatAdapter,
    extraParams: {
      baseUrl,
      // What a NEW conversation locks; a restored one keeps its own snapshot,
      // so flipping the toggle can't change the tool schemas and skills variant
      // an open conversation is already running under.
      smallModelMode: settings.smallModelMode,
      provider: settings.provider,
      apiKey: resolvedApiKey,
      systemInstructionOverride,
      // The notation a NEW conversation locks and then sends on every request.
      // This is the value the Tools tab is showing, seeded from the device
      // global — so the chat runs the notation the user can see, and changing it
      // no longer reaches back into conversations already in flight. A restored
      // conversation ignores this in favor of its own locked snapshot. The first
      // send is gated below until this is a real answer rather than the
      // provisional mount-time default.
      notation: settings.notation,
      // The budget a conversation pins when its client is built. Unlike the
      // fields above there is no saved snapshot to prefer, so a restored
      // conversation pins whatever is set now.
      maxToolSteps: settings.maxToolSteps,
      [SUBAGENT_PRESET_PARAM]: subagentPreset,
    },
    autoSaveRef,
    pendingForkRef,
  });

  const { chat, wrappedHandleSend, wrappedClearConversation } =
    useConversationLock({ chat: aiSdkChat });

  // Hold the first send until everything it LOCKS has finished loading: the
  // custom system prompt (else a turn fired during the fetch locks the built-in
  // instruction when the user has an override) and the notation (else it locks
  // the provisional default and teaches the wrong grammar for the whole
  // conversation). The /config wait covers serverLiveApiEnabled too, which
  // the stamp above pins just as permanently. A notation kept in this browser
  // is known before /config answers, so wait on the answer itself as well.
  // Transparent once they have resolved.
  const gatedHandleSend = useFirstSendGate(
    systemPromptDoc.status.kind === "loading" ||
      !settings.notationKnown ||
      remoteConfig.serverNotation == null,
    wrappedHandleSend,
  );

  useSyncSmallModelMode(
    remoteConfig.serverSmallModelMode,
    chat.activeSmallModelMode,
    settings.setSmallModelMode,
    remoteConfig.postSmallModelMode,
  );

  // Every switch/new/delete/back-forward tears the conversation down through
  // this, so it is also where a stream cut short by the user gets saved.
  const endStream = useStreamEndAutosave({
    isAssistantResponding: chat.isAssistantResponding,
    autoSaveRef,
    clearConversation: wrappedClearConversation,
  });
  // Counts composer resets. The composer is keyed on it, so its draft and any
  // image still loading stay with the conversation they were made in. The
  // active id can't serve: it also changes when a first send or a fork mints
  // one. useConversations calls this only when it leaves the conversation the
  // composer belongs to, so re-opening the active one or starting a new chat
  // from an empty one keeps the draft.
  const [conversationEpoch, setConversationEpoch] = useState(0);
  const resetComposer = useCallback(
    () => setConversationEpoch((epoch) => epoch + 1),
    [],
  );

  const conversationManager = useConversations({
    getChatHistory: chat.getChatHistory,
    restoreChatHistory: chat.restoreChatHistory,
    clearConversation: endStream,
    resetComposer,
    activeMeta: {
      activeModel: chat.activeModel,
      activeProvider: chat.activeProvider,
      activeThinking: chat.activeThinking,
      activeSmallModelMode: chat.activeSmallModelMode,
      // Snapshot the LOCKED instruction (what this conversation actually ran
      // with), not the current global override — so editing the global later
      // doesn't rewrite an existing conversation's record. Same for notation.
      activeSystemInstruction: chat.activeSystemInstruction,
      activeNotation: chat.activeNotation,
      // The toolset the live client was built with, which is the current one —
      // recorded so a later restore can tell the user the tools have moved.
      activeEnabledTools: chat.activeEnabledTools,
      // Kept on saves even if the stored row can't be read back.
      activeImported: chat.activeImported,
    },
    onForeignRecord,
    pendingForkRef,
    undoDelete,
    isAssistantResponding: chat.isAssistantResponding,
  });

  useEffect(() => {
    /* v8 ignore start -- auto-save ref: only invoked during streaming */
    autoSaveRef.current = () =>
      void conversationManager.saveCurrentConversation(Date.now());
    /* v8 ignore stop */
  }, [conversationManager]);

  useClearViewingModeOnReset(
    conversationManager.activeConversationId,
    clearViewingMode,
  );

  const transfer = useConversationTransfer(conversationManager.refreshList);
  const conversationHandlers = useConversationHandlers(
    conversationManager,
    chat.stopResponse,
    clearViewingMode,
    chat.isAssistantResponding,
  );

  const conversationPanelState = useConversationPanelState({
    conversationManager,
    transfer,
    viewState,
    setViewState,
    handlers: conversationHandlers,
  });

  const headerInfo = useChatModeReporting({
    chat,
    settings,
    display,
    enabledToolsCount,
    totalToolsCount,
    defaultToolsCount,
    enabledToolsDiverge,
    handleDeleteAll: conversationHandlers.handleDeleteAll,
    handleDeleteUnbookmarked: conversationHandlers.handleDeleteUnbookmarked,
    setModeContext,
  });

  // Sibling-branch arrows for the active conversation. Recomputes when the
  // active conversation or the list changes (a fork was created/deleted).
  const branchPoints = useBranchNav(
    conversationManager.activeConversationId,
    conversationManager.conversations,
  );
  const branchNav: BranchNavState = {
    points: branchPoints,
    onSwitch: conversationManager.switchConversation,
  };

  return {
    chat,
    conversationEpoch,
    wrappedHandleSend: gatedHandleSend,
    conversationPanelState,
    headerInfo,
    branchNav,
    // Show the LOCKED instruction for the active conversation (accurate once a
    // chat has sent its first turn). Fall back to the current resolved
    // instruction when none is locked — a brand-new not-yet-locked chat, or a
    // pre-1.5 conversation restored from before instruction-locking existed.
    // Legacy records never stored their instruction, so it can't be recovered:
    // the current one is the only sane default to display and to continue with,
    // even though it may not match what that old chat originally used.
    systemInstruction:
      chat.activeSystemInstruction ?? effectiveSystemInstruction,
    importedPromptDiffers: importedPromptDiffers(
      chat.activeImported,
      chat.activeSystemInstruction,
      effectiveSystemInstruction,
      systemPromptDoc.status.kind === "ready",
    ),
  };
}

/**
 * Compute the branch points (sibling-paging arrow positions) for the active
 * conversation. Reads the full, uncollapsed conversation list so every sibling
 * is visible, and recomputes whenever the active conversation changes or the
 * list refreshes (a fork was created or deleted). The branch family is small and
 * the list is capped, so the read is cheap.
 * @param activeConversationId - Id of the conversation currently being viewed
 * @param refreshSignal - Any value that changes when the conversation list does;
 *   used only to retrigger the computation (e.g. the collapsed summary array)
 * @returns Branch points for the active conversation (empty when none)
 */
export function useBranchNav(
  activeConversationId: string | null,
  refreshSignal: unknown,
): BranchPoint[] {
  const [points, setPoints] = useState<BranchPoint[]>([]);

  useEffect(() => {
    if (activeConversationId == null) {
      setPoints([]);

      return undefined;
    }

    let cancelled = false;

    void listAllConversationSummaries().then((summaries) => {
      if (cancelled) {
        return;
      }

      setPoints(computeBranchPoints(activeConversationId, summaries));
    });

    return () => {
      cancelled = true;
    };
    // refreshSignal is a deliberate retrigger input, not read in the body.
  }, [activeConversationId, refreshSignal]);

  return points;
}
