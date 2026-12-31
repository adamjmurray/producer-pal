// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { isCompactionMessage } from "#webui/chat/helpers/message-formatting";
import { type ThinkingScaleEffort } from "#webui/chat/sdk/provider/thinking-levels";
import { useEffect, useState } from "preact/hooks";
import {
  AppShell,
  type ConversationPanelState,
} from "#webui/components/AppShell";
import {
  type EnqueueMessageHandler,
  type MessageOverrides,
  type RateLimitState,
  type SendMessageHandler,
} from "#webui/hooks/chat/use-chat-types";
import { type QueuedMessage } from "#webui/hooks/chat/use-message-queue";
import { type BranchNavState } from "#webui/lib/conversation-branches";
import { type UIMessage } from "#webui/types/messages";
import { ChatStart } from "./ChatStart";
import { ChatInput } from "./controls/composer/ChatInput";
import { type HeaderInfo } from "./controls/header/HeaderActions";
import { RateLimitIndicator } from "./controls/RateLimitIndicator";
import { ToolLimitNotice } from "./controls/ToolLimitNotice";
import { type MessageActions } from "./assistant/MessageRow";
import { MessageList } from "./MessageList";

/**
 * Props for the main chat screen layout
 */
interface ChatScreenProps extends MessageActions {
  messages: UIMessage[];
  isAssistantResponding: boolean;
  /** Whether a manual compaction is in progress (drives the "Compacting…" footer) */
  isCompacting?: boolean;
  rateLimitState: RateLimitState | null;
  toolLimitReached: boolean;
  /** Whether chat has been set up. Until it has, sending is blocked and the
   * start screen asks for setup. */
  chatSetUp: boolean;
  handleSend: SendMessageHandler;
  enqueueMessage: EnqueueMessageHandler;
  queuedMessages: QueuedMessage[];
  onRemoveQueued: (id: number) => void;
  onUndoCompaction?: () => void;
  canUndoCompaction?: boolean;
  headerInfo: HeaderInfo;
  activeThinking: string | null;
  defaultThinking: string;
  /** Thinking levels the conversation's model takes */
  thinkingLevels: readonly ThinkingScaleEffort[];
  mcpStatus: "connected" | "connecting" | "error";
  mcpError: string | null;
  checkMcpConnection: () => Promise<void>;
  onOpenSettings: () => void;
  onOpenToolsSettings: () => void;
  onOpenConnectionSettings: () => void;
  onOpenInstallationSettings: () => void;
  onOpenContext: () => void;
  /** Open the context editor's Instructions tab (the system prompt). */
  onOpenInstructions: () => void;
  onStop: () => void;
  showTimestamps: boolean;
  showTokenUsage: boolean;
  conversationPanel: ConversationPanelState;
  /**
   * Changes whenever the conversation is switched away from, started anew or
   * deleted. The composer remounts on it, dropping the draft and any image
   * still loading so neither lands in the next conversation.
   */
  conversationEpoch?: number;
  branchNav?: BranchNavState;
  /** System instruction shown as a collapsible notice atop the transcript. */
  systemInstruction?: string;
  /** The conversation was imported with a system prompt unlike the user's own. */
  importedPromptDiffers?: boolean;
}

/**
 * Main chat screen component
 * @param props - ChatScreenProps
 * @param props.messages - Chat messages
 * @param props.isAssistantResponding - Whether assistant is currently responding
 * @param props.isCompacting - Whether a manual compaction is in progress
 * @param props.rateLimitState - Rate limit retry state
 * @param props.toolLimitReached - Whether the last response hit the tool-call limit
 * @param props.handleSend - Send message handler
 * @param props.enqueueMessage - Queue a message while the assistant is responding
 * @param props.queuedMessages - Messages waiting to be sent
 * @param props.onRemoveQueued - Remove a queued message by id
 * @param props.handleRetry - Retry message handler
 * @param props.handleEdit - Edit message handler
 * @param props.handleCompact - Compact-up-to-here handler
 * @param props.onUndoCompaction - Undo the last compaction
 * @param props.canUndoCompaction - Whether the last compaction can be undone
 * @param props.headerInfo - Header display state
 * @param props.activeThinking - Locked thinking level from conversation
 * @param props.defaultThinking - Default thinking level from settings
 * @param props.mcpStatus - MCP connection status
 * @param props.mcpError - MCP error message
 * @param props.checkMcpConnection - Reconnect to MCP
 * @param props.onOpenSettings - Open settings callback
 * @param props.onOpenToolsSettings - Open tools settings tab
 * @param props.onOpenConnectionSettings - Open connection settings tab
 * @param props.onStop - Stop response callback
 * @param props.showTimestamps - Whether to show message timestamps
 * @param props.conversationPanel - Conversation history panel state
 * @param props.branchNav - Sibling-branch paging state for the ‹ n/m › arrows
 * @returns Chat screen element
 */
export function ChatScreen(props: ChatScreenProps) {
  const {
    messages,
    isAssistantResponding,
    isCompacting,
    rateLimitState,
    toolLimitReached,
    chatSetUp,
    conversationEpoch,
    handleSend,
    enqueueMessage,
    headerInfo,
    mcpStatus,
    conversationPanel,
    onOpenSettings,
    onOpenToolsSettings,
    onOpenConnectionSettings,
    onOpenInstallationSettings,
    onOpenContext,
    onStop,
  } = props;
  const [thinking, setThinking] = useThinkingOverride(props);

  const currentOverrides: MessageOverrides = { thinking };

  return (
    <AppShell
      headerInfo={headerInfo}
      mcpStatus={mcpStatus}
      conversationPanel={conversationPanel}
      onOpenSettings={onOpenSettings}
      onOpenToolsSettings={onOpenToolsSettings}
      onOpenConnectionSettings={onOpenConnectionSettings}
      onOpenInstallationSettings={onOpenInstallationSettings}
      onOpenContext={onOpenContext}
    >
      {/* The composer is first in the DOM so Tab reaches the input, Send and
          the other composer controls without walking every button and link in
          the transcript; `order` puts it back below the transcript on screen.
          Screen readers follow the DOM, so they meet the composer first too. */}
      <div className="order-2 flex flex-col">
        {rateLimitState?.isRetrying && (
          <RateLimitIndicator
            retryAttempt={rateLimitState.attempt}
            maxAttempts={rateLimitState.maxAttempts}
            retryDelayMs={rateLimitState.delayMs}
            onCancel={onStop}
          />
        )}

        {toolLimitReached && !isAssistantResponding && (
          <ToolLimitNotice
            onContinue={() =>
              void handleSend(
                "Please continue from where you left off.",
                currentOverrides,
              )
            }
            disabled={isAssistantResponding}
          />
        )}

        <ChatInput
          key={conversationEpoch}
          handleSend={handleSend}
          onEnqueue={enqueueMessage}
          isAssistantResponding={isAssistantResponding}
          hasError={conversationHasError(messages)}
          isCompacting={isCompacting}
          setupRequired={!chatSetUp}
          onStop={onStop}
          thinking={thinking}
          onThinkingChange={setThinking}
          thinkingLevels={props.thinkingLevels}
        />
      </div>

      <div className="order-1 flex-1 overflow-y-auto">
        <Transcript {...props} overrides={currentOverrides} />
      </div>
    </AppShell>
  );
}

/**
 * The transcript pane: the start screen for an empty conversation, otherwise
 * the message list.
 * @param props - The chat screen's props, plus the per-message overrides
 * @param props.overrides - Overrides the start screen's Quick Connect sends with
 * @returns Start screen or message list
 */
function Transcript(props: ChatScreenProps & { overrides: MessageOverrides }) {
  const {
    messages,
    mcpStatus,
    mcpError,
    chatSetUp,
    onOpenConnectionSettings,
    checkMcpConnection,
    handleSend,
    overrides,
    headerInfo,
    branchNav,
    canUndoCompaction,
    handleCompact,
    handleEdit,
    handleRetry,
    importedPromptDiffers,
    isAssistantResponding,
    isCompacting,
    onOpenInstructions,
    onRemoveQueued,
    onUndoCompaction,
    queuedMessages,
    showTimestamps,
    showTokenUsage,
    systemInstruction,
  } = props;

  if (messages.length === 0) {
    return (
      <ChatStart
        mcpStatus={mcpStatus}
        mcpError={mcpError}
        chatSetUp={chatSetUp}
        onSetUpChat={onOpenConnectionSettings}
        checkMcpConnection={checkMcpConnection}
        handleSend={handleSend}
        overrides={overrides}
      />
    );
  }

  return (
    <MessageList
      messages={messages}
      queuedMessages={queuedMessages}
      onRemoveQueued={onRemoveQueued}
      isAssistantResponding={isAssistantResponding}
      isCompacting={isCompacting}
      handleRetry={handleRetry}
      handleEdit={handleEdit}
      handleCompact={handleCompact}
      onUndoCompaction={onUndoCompaction}
      canUndoCompaction={canUndoCompaction}
      showTimestamps={showTimestamps}
      showTokenUsage={showTokenUsage}
      requestedModel={headerInfo.activeModel}
      branchNav={branchNav}
      systemInstruction={systemInstruction}
      importedPromptDiffers={importedPromptDiffers}
      onOpenInstructions={onOpenInstructions}
    />
  );
}

/**
 * Check if the conversation is in an error state (last reply is an error).
 * When true, the user must retry, edit or compact to continue. An error before
 * a compaction doesn't count: the model no longer sees that turn.
 * @param messages - Current UI messages
 * @returns True if the conversation ends in an error
 */
function conversationHasError(messages: UIMessage[]): boolean {
  const last = messages.findLast(
    (m) => m.role === "model" || isCompactionMessage(m),
  );

  return last?.parts.some((p) => p.type === "error") ?? false;
}

/**
 * Per-conversation thinking override. Settings changes apply immediately,
 * while conversation switches restore the locked level.
 * @param props - Props with activeThinking and defaultThinking
 * @returns [thinking, setThinking] state tuple
 */
function useThinkingOverride(
  props: Pick<ChatScreenProps, "activeThinking" | "defaultThinking">,
): [string, (v: string) => void] {
  const { activeThinking, defaultThinking } = props;
  const [thinking, setThinking] = useState(activeThinking ?? defaultThinking);

  useEffect(() => {
    setThinking(defaultThinking);
  }, [defaultThinking]);

  // Restore locked level for existing conversations, reset to default for new.
  // defaultThinking is excluded from deps: it has its own sync effect above.
  useEffect(
    () => setThinking(activeThinking ?? defaultThinking),
    [activeThinking], // eslint-disable-line react-hooks/exhaustive-deps -- defaultThinking synced separately
  );

  return [thinking, setThinking];
}
