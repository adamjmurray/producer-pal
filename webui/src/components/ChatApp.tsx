// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { ChatScreen } from "#webui/components/chat/ChatScreen";
import { type ModeAppProps } from "#webui/components/mode-context";
import { useThinkingLevels } from "#webui/hooks/settings/helpers/use-thinking-levels";
import {
  type ChatModeProps,
  useChatModeState,
} from "#webui/hooks/chat/use-chat-mode-state";

interface ChatAppProps extends ModeAppProps, ChatModeProps {}

/**
 * Chat mode: text-based chat UI (any AI SDK provider). The chat-specific hook
 * graph (useChat, conversations, transfer, etc.) lives in `useChatModeState`;
 * this component is just the JSX shell that hands the result to ChatScreen.
 *
 * @param props - ChatAppProps
 * @returns Chat screen wrapped in AppShell (via ChatScreen)
 */
export function ChatApp(props: ChatAppProps) {
  const {
    settings,
    display,
    mcpStatus,
    mcpError,
    checkMcpConnection,
    onOpenSettings,
    onOpenToolsSettings,
    onOpenConnectionSettings,
    onOpenInstallationSettings,
    onOpenContext,
    onOpenInstructions,
  } = props;

  const {
    chat,
    conversationEpoch,
    wrappedHandleSend,
    conversationPanelState,
    headerInfo,
    branchNav,
    systemInstruction,
    importedPromptDiffers,
  } = useChatModeState(props);
  // The open conversation's model, else the one a new chat would use.
  const thinkingProvider = chat.activeProvider ?? settings.savedProvider;
  const thinkingLevels = useThinkingLevels(
    thinkingProvider,
    chat.activeModel ?? settings.savedModel,
    settings.getProviderConnection(thinkingProvider).baseUrl,
  );

  return (
    <ChatScreen
      messages={chat.messages}
      isAssistantResponding={chat.isAssistantResponding || chat.isCompacting}
      isCompacting={chat.isCompacting}
      rateLimitState={chat.rateLimitState}
      toolLimitReached={chat.toolLimitReached}
      chatSetUp={settings.chatSetUp}
      handleSend={wrappedHandleSend}
      enqueueMessage={chat.enqueueMessage}
      queuedMessages={chat.queuedMessages}
      onRemoveQueued={chat.removeMessage}
      handleRetry={chat.handleRetry}
      handleEdit={chat.handleEdit}
      handleCompact={chat.compact}
      onUndoCompaction={chat.undoCompaction}
      canUndoCompaction={chat.canUndoCompaction}
      headerInfo={headerInfo}
      activeThinking={chat.activeThinking}
      defaultThinking={settings.thinking}
      thinkingLevels={thinkingLevels}
      mcpStatus={mcpStatus}
      mcpError={mcpError}
      checkMcpConnection={checkMcpConnection}
      onOpenSettings={onOpenSettings}
      onOpenToolsSettings={onOpenToolsSettings}
      onOpenConnectionSettings={onOpenConnectionSettings}
      onOpenInstallationSettings={onOpenInstallationSettings}
      onOpenContext={onOpenContext}
      onOpenInstructions={onOpenInstructions}
      onStop={chat.stopResponse}
      showTimestamps={display.showTimestamps}
      showTokenUsage={display.showTokenUsage}
      conversationPanel={conversationPanelState}
      conversationEpoch={conversationEpoch}
      branchNav={branchNav}
      systemInstruction={systemInstruction}
      importedPromptDiffers={importedPromptDiffers}
    />
  );
}
