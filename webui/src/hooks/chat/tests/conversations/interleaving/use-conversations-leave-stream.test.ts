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
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useStreamEndAutosave } from "#webui/hooks/chat/helpers/conversations/use-stream-end-autosave";
import {
  listAllConversationSummaries,
  loadConversation,
  saveConversation,
} from "#webui/lib/conversation-db";
import { createTestRecord } from "#webui/test-utils/conversation-test-helpers";
import {
  createConversationsProps,
  fireHashChange,
  resetConversationsTestState,
  useConversationsWithUndo,
  waitForEffects,
} from "#webui/hooks/chat/tests/conversations/use-conversations-test-helpers";

const TAIL = "reply streamed so far";

/**
 * Render useConversations the way production wires it while a reply streams:
 * the teardown is the stream-end autosave, and tearing down aborts the stream.
 * @param onForeignRecord - Voice handoff, or undefined for none
 * @returns The hook, the stream's abort controller and the chat-history state
 */
async function renderMidStream(onForeignRecord?: () => void) {
  const { props, state } = createConversationsProps();
  const controller = new AbortController();
  const { result } = renderHook(() => {
    const autoSaveRef = useRef<(() => void) | null>(null);
    const endStream = useStreamEndAutosave({
      isAssistantResponding: true,
      autoSaveRef,
      clearConversation: () => controller.abort(),
    });
    const manager = useConversationsWithUndo({
      ...props,
      onForeignRecord,
      clearConversation: endStream,
      isAssistantResponding: true,
    });

    autoSaveRef.current = () =>
      void manager.saveCurrentConversation(Date.now());

    return manager;
  });

  await waitForEffects();

  return { result, controller, state };
}

describe("leaving a conversation mid-reply by URL hash", () => {
  beforeEach(async () => {
    await resetConversationsTestState();
    // The user said yes to "this will stop the response".
    vi.stubGlobal("confirm", vi.fn().mockReturnValue(true));
  });
  afterEach(() => vi.unstubAllGlobals());

  /**
   * Open a saved conversation, then stream a reply into it.
   * @param handle - The mounted hook
   * @returns The id of the conversation being streamed into
   */
  async function streamIntoSavedConversation(
    handle: Awaited<ReturnType<typeof renderMidStream>>,
  ): Promise<string> {
    const { result, state } = handle;

    state.chatHistory = [{ role: "user", content: "first" }];
    await act(() => result.current.saveCurrentConversation());
    const id = result.current.activeConversationId as string;

    state.chatHistory = [
      { role: "user", content: "first" },
      { role: "assistant", content: TAIL },
    ];

    return id;
  }

  it("stops the stream and keeps a voice record intact, saving the tail under its own id", async () => {
    const voiceId = "voice-1";

    await saveConversation(
      createTestRecord({
        id: voiceId,
        sessionType: "voice",
        messages: [],
        voiceHistory: [{ role: "user", content: "spoken" }] as never,
      }),
    );
    const handle = await renderMidStream(() => {});
    const chatId = await streamIntoSavedConversation(handle);

    window.location.hash = voiceId;
    await fireHashChange();
    await waitForEffects();

    expect(handle.controller.signal.aborted).toBe(true);
    expect(handle.result.current.activeConversationId).toBe(voiceId);

    const voice = await loadConversation(voiceId);

    expect(voice?.sessionType).toBe("voice");
    expect(voice?.voiceHistory).toStrictEqual([
      { role: "user", content: "spoken" },
    ]);
    expect(voice?.messages).toStrictEqual([]);

    const chat = await loadConversation(chatId);

    expect(chat?.messages).toContainEqual({
      role: "assistant",
      content: TAIL,
    });
  });

  it("stops the stream when the record is gone, saving the tail under its own id", async () => {
    const handle = await renderMidStream();
    const chatId = await streamIntoSavedConversation(handle);

    window.location.hash = "no-such-conversation";
    await fireHashChange();
    await waitForEffects();

    expect(handle.controller.signal.aborted).toBe(true);
    expect(handle.result.current.activeConversationId).toBeNull();

    const chat = await loadConversation(chatId);

    expect(chat?.messages).toContainEqual({
      role: "assistant",
      content: TAIL,
    });
    expect(await listAllConversationSummaries()).toHaveLength(1);
  });
});
