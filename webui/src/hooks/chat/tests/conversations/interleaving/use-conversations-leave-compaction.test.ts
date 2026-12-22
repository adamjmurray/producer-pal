// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

/**
 * @vitest-environment happy-dom
 */
import "fake-indexeddb/auto";
import { act, renderHook } from "@testing-library/preact";
import { useRef } from "preact/hooks";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useStreamEndAutosave } from "#webui/hooks/chat/helpers/conversations/use-stream-end-autosave";
import {
  createConversationsProps,
  fireHashChange,
  resetConversationsTestState,
  useConversationsWithUndo,
  waitForEffects,
} from "#webui/hooks/chat/tests/conversations/use-conversations-test-helpers";
import {
  createMockAdapter,
  MockChatClient,
} from "#webui/hooks/chat/tests/helpers/use-chat-test-helpers";
import { useCompaction } from "#webui/hooks/chat/use-compaction";
import { loadConversation, saveConversation } from "#webui/lib/conversation-db";
import { openGate } from "#webui/test-utils/async-test-helpers";
import { createTestRecord } from "#webui/test-utils/conversation-test-helpers";

const VOICE_ID = "voice-1";
const VOICE_HISTORY = [{ role: "user", content: "spoken" }];

/**
 * Render useConversations wired as in production for the parts that matter
 * here: the real stream-end teardown, and a real useCompaction whose client
 * the teardown drops (as useChat's clearConversation does).
 * @returns The hook, the compaction hook, and the voice hand-off spy
 */
async function renderWithCompaction() {
  const { props } = createConversationsProps();
  const onForeignRecord = vi.fn();
  const client = new MockChatClient();
  const clientRef = { current: client as MockChatClient | null };
  const [gate, release] = openGate();

  client.chatHistory = [{ role: "user", content: "first" }];
  client.summarize.mockImplementation(async () => {
    await gate;

    return "the summary";
  });

  const { result } = renderHook(() => {
    const autoSaveRef = useRef<(() => void) | null>(null);
    const compaction = useCompaction({
      clientRef,
      bootstrapClientRef: undefined,
      pendingHistoryRef: { current: null },
      adapter: createMockAdapter(),
      autoSaveRef,
      messages: [
        {
          role: "user",
          parts: [{ type: "text", content: "first" }],
          rawHistoryIndex: 0,
        },
      ],
      isAssistantResponding: false,
      setMessages: vi.fn(),
    });
    const endStream = useStreamEndAutosave({
      isAssistantResponding: false,
      autoSaveRef,
      clearConversation: () => {
        clientRef.current = null;
      },
    });
    const manager = useConversationsWithUndo({
      ...props,
      getChatHistory: () => clientRef.current?.chatHistory ?? [],
      onForeignRecord,
      clearConversation: endStream,
    });

    autoSaveRef.current = () =>
      void manager.saveCurrentConversation(Date.now());

    return { manager, compaction };
  });

  await waitForEffects();

  return { result, client, release, onForeignRecord };
}

describe("leaving for a voice conversation by URL hash", () => {
  beforeEach(async () => {
    await resetConversationsTestState();
    await saveConversation(
      createTestRecord({
        id: VOICE_ID,
        sessionType: "voice",
        messages: [],
        voiceHistory: VOICE_HISTORY as never,
      }),
    );
  });

  it("keeps the voice record when a summary finishes after the hand-off", async () => {
    const { result, release, onForeignRecord } = await renderWithCompaction();

    await act(() => result.current.manager.saveCurrentConversation());
    const chatId = result.current.manager.activeConversationId as string;

    await act(async () => {
      void result.current.compaction.compact(0);
    });

    window.location.hash = VOICE_ID;
    await fireHashChange();
    await waitForEffects();
    expect(onForeignRecord).toHaveBeenCalledOnce();

    release();
    await waitForEffects();

    const voice = await loadConversation(VOICE_ID);

    expect(voice?.sessionType).toBe("voice");
    expect(voice?.voiceHistory).toStrictEqual(VOICE_HISTORY);
    expect(voice?.messages).toStrictEqual([]);
    const chat = await loadConversation(chatId);

    expect(chat?.messages).toHaveLength(1);
  });

  it("hands off with nothing in flight, leaving the hash on the voice id", async () => {
    const { result, onForeignRecord } = await renderWithCompaction();

    window.location.hash = VOICE_ID;
    await fireHashChange();
    await waitForEffects();

    expect(onForeignRecord).toHaveBeenCalledWith(
      expect.objectContaining({ id: VOICE_ID }),
    );
    expect(result.current.manager.activeConversationId).toBe(VOICE_ID);
    expect(window.location.hash.slice(1)).toBe(VOICE_ID);
  });
});
