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
import { reconcileDanglingToolCalls } from "#webui/chat/sdk/build-model-messages";
import { type TransferNotificationData } from "#webui/components/chat/TransferNotification";
import { isLeavingLive } from "#webui/hooks/chat/helpers/conversations/is-leaving-live";
import { useRestoreFromHash } from "#webui/hooks/chat/helpers/conversations/view/use-restore-from-hash";
import { useViewSequence } from "#webui/hooks/chat/helpers/conversations/view/use-view-sequence";
import { useBulkDeletes } from "#webui/hooks/chat/helpers/conversations/use-bulk-deletes";
import { confirmLeavingStream } from "#webui/hooks/chat/helpers/conversations/confirm-leaving-stream";
import { useLimitNotification } from "#webui/hooks/chat/helpers/notifications/use-limit-notification";
import { type UndoDeleteReturn } from "#webui/hooks/chat/helpers/notifications/use-undo-delete";
import { buildLockedSettings } from "#webui/hooks/chat/helpers/conversations/conversation-save-record";
import { resolvePanelNotification } from "#webui/hooks/chat/helpers/conversations/panel-notification";
import {
  getHashConversationId,
  setLocationHash,
  useHashNavigation,
} from "#webui/hooks/chat/helpers/conversations/view/use-hash-navigation";
import { writeConversation } from "#webui/hooks/chat/helpers/conversations/write-conversation";
import {
  type SyncActiveMetaParams,
  useSyncActiveMeta,
} from "#webui/hooks/chat/helpers/use-sync-active-meta";
import {
  deleteOneConversation,
  renameStoredConversation,
  toggleStoredBookmark,
} from "#webui/lib/conversations/conversation-edits";
import {
  type ConversationStore,
  DEFAULT_META,
  createConversationStore,
  type RestoredSettings,
} from "#webui/lib/conversations/conversation-store";
import { type PendingForkRef } from "#webui/hooks/chat/use-chat-types";
import {
  type ConversationRecord,
  type ConversationSummary,
  listConversations,
  loadConversation,
} from "#webui/lib/conversation-db";

interface UseConversationsProps {
  getChatHistory: () => unknown[];
  restoreChatHistory: (
    chatHistory: unknown[],
    lockedSettings?: RestoredSettings,
  ) => void;
  clearConversation: () => void;
  /** Wipes the composer's draft and images. Called when the conversation the
   * composer belongs to goes away, not on every teardown. */
  resetComposer: () => void;
  /** The active conversation's locked settings, mirrored into the store and
   * snapshotted onto saved records. */
  activeMeta: SyncActiveMetaParams;
  /** Invoked on a voice record, so the parent switches modes and the voice hook
   * picks it up from the URL hash. Omitted: the active id is cleared. */
  onForeignRecord?: (record: ConversationRecord) => void;
  /** Shared signal set by an edit/retry fork; consumed on the next save to
   * branch the conversation into a new record instead of overwriting it. */
  pendingForkRef?: PendingForkRef;
  /** App-owned undo stack, so a delete made here survives a switch to voice. */
  undoDelete: UndoDeleteReturn;
  /** Whether a response is streaming, so browser back/forward asks first. */
  isAssistantResponding?: boolean;
}

/** What the conversation list offers, in chat and voice alike. */
export interface ConversationListActions {
  switchConversation: (id: string) => Promise<void>;
  startNewConversation: () => void;
  deleteConversation: (id: string) => Promise<void>;
  deleteAllConversations: () => Promise<void>;
  deleteUnbookmarkedConversations: () => Promise<void>;
  renameConversation: (id: string, title: string | null) => Promise<void>;
  toggleBookmark: (id: string) => Promise<void>;
  refreshList: () => Promise<void>;
}

export interface UseConversationsReturn extends ConversationListActions {
  conversations: ConversationSummary[];
  activeConversationId: string | null;
  /** Active panel notification: an undo-delete banner when one is pending,
   * otherwise the conversation-limit/save-error banner. */
  notification: TransferNotificationData | null;
  dismissNotification: () => void;
  saveCurrentConversation: (updatedAt?: number) => Promise<void>;
}

/**
 * Manages conversation persistence: save, load, switch, and list.
 *
 * The conversation, its id, and its write queue live in a
 * {@link ConversationStore}, which decides which writes land; this hook is the
 * React surface over it plus the DB calls. The active id is mirrored into the
 * URL hash for browser back/forward.
 * @param props - Chat hook methods for reading/writing conversation state
 * @param props.getChatHistory - Returns current chat history for saving
 * @param props.restoreChatHistory - Loads a saved chat history into the chat hook
 * @param props.clearConversation - Clears the current conversation
 * @param props.resetComposer - Wipes the composer when its conversation is left
 * @param props.activeMeta - Locked conversation metadata (model/provider/etc. + system instruction)
 * @param props.onForeignRecord - Optional callback invoked when a voice record is encountered; parent should switch modes
 * @param props.pendingForkRef - Shared signal consumed on save to branch the conversation into a new record
 * @param props.undoDelete - App-owned undo-delete stack shared with voice mode
 * @param props.isAssistantResponding - Whether a response is streaming right now
 * @returns Conversation management state and handlers
 */
export function useConversations({
  getChatHistory,
  restoreChatHistory,
  clearConversation,
  resetComposer,
  activeMeta,
  onForeignRecord,
  pendingForkRef,
  undoDelete,
  isAssistantResponding = false,
}: UseConversationsProps): UseConversationsReturn {
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const limit = useLimitNotification();
  // Destructured because the hook returns a fresh object every render, and the
  // retire effect below depends on it: taking `limit` itself would clear the
  // banner on the very next render instead of when the conversation changes.
  const { retireSaveRefused } = limit;
  const [activeConversationId, setActiveConversationId] = useState<
    string | null
  >(() => getHashConversationId());
  const programmaticHashRef = useRef(false);
  // Failed fork-write attempts, keyed by the id that died. Shared across every
  // save queued behind the same failed fork so writeConversation's retry bound
  // holds across all of them, not just within one.
  const deadForkAttempts = useRef<Map<string, number>>(new Map());
  const view = useViewSequence();

  const publishActiveId = useCallback((id: string | null) => {
    setActiveConversationId(id);

    // Only guard if the hash will actually change — setting the same hash
    // doesn't fire hashchange, leaving the flag stuck. Clearing it goes through
    // replaceState, which doesn't fire hashchange either.
    if (id != null && id !== getHashConversationId()) {
      programmaticHashRef.current = true;
    }

    setLocationHash(id);
  }, []);

  const store = useMemo((): ConversationStore => {
    const created = createConversationStore(getHashConversationId());

    created.onActiveIdChange(publishActiveId);

    return created;
  }, [publishActiveId]);

  useSyncActiveMeta(store.metaRef, activeMeta);

  const refreshList = useCallback(async () => {
    // Pass the active id so its branch family is represented by the conversation
    // being viewed — keeps the sidebar highlight (and bookmark state) on the
    // active sibling even when it isn't the family's most recent member.
    const list = await listConversations(store.activeId());

    setConversations(list);
  }, [store]);

  // Undo restores into whichever mode is mounted, so hand it this one's list
  // refresher for as long as chat is the mounted mode.
  useEffect(() => {
    undoDelete.setRefreshList(refreshList);
  }, [undoDelete, refreshList]);

  // "This conversation is no longer in storage" stands until dismissed, which
  // is right while the user is still in that conversation and wrong the moment
  // they leave it. Switching, starting a new one and deleting the live one all
  // move the active id, so retire it here rather than at each of them.
  useEffect(() => {
    retireSaveRefused();
  }, [activeConversationId, retireSaveRefused]);

  const restoreRecord = useCallback(
    (record: ConversationRecord) => {
      // A conversation left mid-tool-call — the tab closed, the page reloaded —
      // is saved with that call still missing its result, because the stream's
      // own reconcile never got to run. Do it here or the card renders as
      // forever "working…" and the next request 400s on the unmatched tool_use.
      // "failed" rather than "canceled": the turn died under the call, nobody
      // stopped it. Same text the wire form already substitutes for this case.
      reconcileDanglingToolCalls(record.messages, 0, "failed");
      restoreChatHistory(record.messages, buildLockedSettings(record));
    },
    [restoreChatHistory],
  );

  useRestoreFromHash({
    refreshList,
    restoreRecord,
    onForeignRecord,
    store,
    view,
  });

  const saveCurrentConversation = useCallback(
    (updatedAt?: number): Promise<void> => {
      const chatHistory = getChatHistory();

      // Nothing to write, so leave any pending fork signal alone. A fork stopped
      // before it streamed reaches here with empty history but the client it
      // built is still installed, so the next save is that fork continuing and
      // must still branch. Consuming the signal here let that save reuse the
      // source id and overwrite it with the fork's history. clearConversation
      // drops the signal when the conversation goes away.
      if (chatHistory.length === 0) {
        return Promise.resolve();
      }

      const fork = pendingForkRef?.current ?? null;

      if (pendingForkRef) {
        pendingForkRef.current = null;
      }

      // Everything this write is judged on is captured here, synchronously, at
      // call time — before any await can move the conversation out from under it.
      const snapshot = store.beginSave(fork != null);

      if (!snapshot) {
        return Promise.resolve();
      }

      // Copy the settings now, not inside the queued body. Switching or
      // starting a conversation mid-stream replaces metaRef before the body
      // runs, and this write would then stamp the incoming conversation's
      // model and provider onto the outgoing one's row.
      const refs = {
        id: snapshot.id,
        ...(store.metaRef.current ?? DEFAULT_META),
      };

      // Queue behind any save already in flight. A fork's first save persists
      // the branch linkage; later saves of that id recover it by reading the
      // record back. Run concurrently, a later save's read could resolve before
      // the fork save's write landed — dropping the linkage and orphaning the
      // branch. The queue makes read-after-write deterministic. writeConversation
      // also handles a fork ahead of this save rolling back and killing the id
      // this save is holding, recovering rather than writing an orphan.
      return store.enqueue(() =>
        writeConversation({
          snapshot,
          fork,
          refs,
          chatHistory,
          updatedAt,
          store,
          pendingForkRef,
          deadForkAttempts: deadForkAttempts.current,
          limit,
          refreshList,
        }),
      );
    },
    [getChatHistory, refreshList, limit, pendingForkRef, store],
  );

  const switchConversation = useCallback(
    async (id: string) => {
      const seq = view.next();
      const record = await loadConversation(id, {
        tolerateImageFailure: true,
      });

      if (seq !== view.current()) {
        return;
      }

      if (!record) {
        // Tear down first, before the active id changes: a reply still streaming
        // or a summary still generating would otherwise save under whatever id
        // the store holds next. The teardown saves a stream under its own id.
        // The screen ends up blank, so the draft of what was on it goes too.
        const leaving = isLeavingLive(store, getChatHistory);

        clearConversation();

        if (leaving) {
          resetComposer();
        }

        store.reset();

        return;
      }

      if (record.sessionType === "voice") {
        // Voice records can't replay through the chat hook. Hand off to the
        // parent, which switches modes so the voice hook can take over.
        // Update the URL hash to the foreign id *before* the mode swap so
        // the freshly-mounted voice hook picks it up from the hash on mount.
        // Same teardown, for the same reason, before the id becomes the voice
        // record's. The text conversation is left, so its draft goes too.
        clearConversation();
        resetComposer();

        if (onForeignRecord) {
          store.adopt(record);
          onForeignRecord(record);
        } else {
          store.reset();
        }

        return;
      }

      // Re-opening the conversation already on screen keeps the draft.
      const leaving = id !== store.activeId();

      clearConversation();

      if (leaving) {
        resetComposer();
      }

      restoreRecord(record);
      store.adopt(record);
      // Re-collapse with the new active id so its family's row reflects — and
      // highlights — the sibling just switched to (e.g. via the branch arrows).
      await refreshList();
    },
    [
      clearConversation,
      getChatHistory,
      resetComposer,
      restoreRecord,
      onForeignRecord,
      refreshList,
      store,
      view,
    ],
  );

  const clearLiveView = useCallback(
    (leaving = true) => {
      view.next();
      clearConversation();

      if (leaving) {
        resetComposer();
      }

      store.reset();
    },
    [clearConversation, resetComposer, store, view],
  );

  const startNewConversation = useCallback(
    () => clearLiveView(isLeavingLive(store, getChatHistory)),
    [clearLiveView, getChatHistory, store],
  );

  // A fork branches off the active conversation, minting its id inside the save.
  // With that conversation going away there is nothing left to branch from, so
  // drop the signal before the teardown autosave reads it — otherwise that save
  // writes a sibling of the doomed record and moves the active id onto it.
  const dropPendingFork = useCallback(() => {
    if (pendingForkRef) {
      pendingForkRef.current = null;
    }
  }, [pendingForkRef]);

  const deleteConversation = useCallback(
    (id: string) =>
      deleteOneConversation({
        store,
        id,
        deleteWithUndo: undoDelete.deleteWithUndo,
        refreshList,
        beforeMark: dropPendingFork,
        onLiveGone: () => clearLiveView(),
      }),
    [clearLiveView, refreshList, undoDelete, dropPendingFork, store],
  );

  const { deleteAllConversations, deleteUnbookmarkedConversations } =
    useBulkDeletes({
      store,
      onLiveRowGone: clearLiveView,
      getChatHistory,
      refreshList,
      dropPendingFork,
      dropUndoable: undoDelete.dropUndoable,
    });

  const renameConversation = useCallback(
    (id: string, title: string | null) =>
      renameStoredConversation(store, refreshList, id, title),
    [refreshList, store],
  );

  const toggleBookmark = useCallback(
    (id: string) => toggleStoredBookmark(store, refreshList, conversations, id),
    [conversations, refreshList, store],
  );

  const confirmLeave = useCallback(
    () => confirmLeavingStream(isAssistantResponding),
    [isAssistantResponding],
  );

  // Route browser back/forward navigation to the matching conversation.
  useHashNavigation({
    programmaticHashRef,
    activeId: store.activeId,
    switchConversation,
    startNewConversation,
    confirmLeave,
  });

  return {
    conversations,
    activeConversationId,
    ...resolvePanelNotification(undoDelete, limit),
    saveCurrentConversation,
    switchConversation,
    startNewConversation,
    deleteConversation,
    deleteAllConversations,
    deleteUnbookmarkedConversations,
    renameConversation,
    toggleBookmark,
    refreshList,
  };
}
