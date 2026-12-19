// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

/**
 * @vitest-environment happy-dom
 */
import "fake-indexeddb/auto";
import { act, renderHook } from "@testing-library/preact";
import {
  waitForHookState,
  openGate,
} from "#webui/test-utils/async-test-helpers";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useUndoDelete } from "#webui/hooks/chat/helpers/notifications/use-undo-delete";
import {
  type ConversationRecord,
  getConversationDb,
  loadConversation,
  resetDbCache,
  saveConversation,
} from "#webui/lib/conversation-db";
import { createTestRecord } from "#webui/test-utils/conversation-test-helpers";

// Wrap saveConversation and loadConversation in spies that delegate to the real
// fake-indexeddb implementation by default, so most tests exercise the real DB.
// Failure tests queue a one-off rejection via mockRejectedValueOnce.
vi.mock(import("#webui/lib/conversation-db"), async (importOriginal) => {
  const actual = await importOriginal();

  return {
    ...actual,
    loadConversation: vi.fn(actual.loadConversation),
    saveConversation: vi.fn(actual.saveConversation),
  };
});

/**
 * Build a minimal conversation record for undo tests.
 * @param overrides - Fields to override on the record
 * @returns A full conversation record
 */
function makeRecord(
  overrides: Partial<ConversationRecord> = {},
): ConversationRecord {
  return createTestRecord({ createdAt: 1000, updatedAt: 1000, ...overrides });
}

/** The rendered hook, as the drivers below take it. */
type UndoResult = { current: ReturnType<typeof useUndoDelete> };

/**
 * Click the banner's action and wait for a failed restore to paint an error.
 * @param result - The rendered hook
 */
async function undoIntoError(result: UndoResult): Promise<void> {
  await act(() => result.current.undoNotification!.action!.onClick());

  await waitForHookState(() =>
    expect(result.current.undoNotification?.type).toBe("error"),
  );
}

/**
 * Render the hook with a refresh spy attached and one deleted record pushed.
 * @param title - Title of the deleted conversation
 * @returns The hook result and the refresh spy
 */
async function setupWithDeleted(title: string) {
  const refreshList = vi.fn().mockResolvedValue(undefined);
  const { result } = renderHook(() => useUndoDelete());

  result.current.setRefreshList(refreshList);
  await act(() => result.current.pushDeleted(makeRecord({ title })));

  return { result, refreshList };
}

describe("useUndoDelete", () => {
  beforeEach(async () => {
    await resetDbCache();
    const db = await getConversationDb();

    await db.clear("conversations");
  });

  it("has no banner initially", () => {
    const { result } = renderHook(() => useUndoDelete());

    expect(result.current.undoNotification).toBeNull();
  });

  it("deleteWithUndo removes the row and offers it back", async () => {
    const { result } = renderHook(() => useUndoDelete());
    const record = makeRecord({ title: "Take me" });

    await saveConversation(record);
    await act(() => result.current.deleteWithUndo(record.id));

    expect(await loadConversation(record.id)).toBeUndefined();
    expect(result.current.undoNotification?.message).toBe(
      "Deleted \u201cTake me\u201d",
    );

    await act(() => result.current.undoNotification!.action!.onClick());

    await waitForHookState(async () =>
      expect(await loadConversation(record.id)).toBeDefined(),
    );
  });

  it("deleteWithUndo shows no banner for an id with no record", async () => {
    const { result } = renderHook(() => useUndoDelete());

    await act(() => result.current.deleteWithUndo("never-existed"));

    expect(result.current.undoNotification).toBeNull();
  });

  it("deleteWithUndo shows no banner when the record is gone by the second read", async () => {
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});

    vi.mocked(loadConversation)
      .mockRejectedValueOnce(new Error("image db unavailable"))
      .mockResolvedValueOnce(undefined);

    const { result } = renderHook(() => useUndoDelete());

    await act(() => result.current.deleteWithUndo("deleted-elsewhere"));
    consoleError.mockRestore();

    expect(result.current.undoNotification).toBeNull();
  });

  it("shows an undo banner naming the deleted conversation", async () => {
    const { result } = renderHook(() => useUndoDelete());

    await act(() =>
      result.current.pushDeleted(makeRecord({ title: "My Chat" })),
    );

    expect(result.current.undoNotification?.message).toBe("Deleted “My Chat”");
    expect(result.current.undoNotification?.type).toBe("warning");
    expect(result.current.undoNotification?.action?.label).toBe("Undo");
  });

  it("falls back to a timestamp label when the record has no title", async () => {
    const { result } = renderHook(() => useUndoDelete());

    await act(() => result.current.pushDeleted(makeRecord({ title: null })));

    expect(result.current.undoNotification?.message).toMatch(/^Deleted “.+”$/);
    expect(result.current.undoNotification?.message).not.toContain("null");
  });

  it("truncates long titles", async () => {
    const { result } = renderHook(() => useUndoDelete());
    const longTitle = "x".repeat(80);

    await act(() =>
      result.current.pushDeleted(makeRecord({ title: longTitle })),
    );

    const message = result.current.undoNotification?.message ?? "";

    expect(message).toContain("…");
    expect(message.length).toBeLessThan(longTitle.length);
  });

  it("restores the deleted record and refreshes on undo", async () => {
    const refreshList = vi.fn().mockResolvedValue(undefined);
    const { result } = renderHook(() => useUndoDelete());

    result.current.setRefreshList(refreshList);
    const record = makeRecord({ title: "Restore me" });

    await act(() => result.current.pushDeleted(record));
    await act(() => result.current.undoNotification!.action!.onClick());

    await waitForHookState(async () => {
      const restored = await loadConversation(record.id);

      expect(restored?.title).toBe("Restore me");
    });
    await waitForHookState(() =>
      expect(result.current.undoNotification).toBeNull(),
    );
    expect(refreshList).toHaveBeenCalled();
  });

  it("supports multi-level undo (history > 1) in LIFO order", async () => {
    const { result } = renderHook(() => useUndoDelete());
    const first = makeRecord({ title: "First" });
    const second = makeRecord({ title: "Second" });

    await act(() => result.current.pushDeleted(first));
    await act(() => result.current.pushDeleted(second));

    // Banner reflects the most recent deletion.
    expect(result.current.undoNotification?.message).toBe("Deleted “Second”");

    await act(() => result.current.undoNotification!.action!.onClick());

    // After undoing Second, it is restored and the banner reveals First.
    await waitForHookState(async () => {
      const restoredSecond = await loadConversation(second.id);

      expect(restoredSecond?.title).toBe("Second");
    });
    await waitForHookState(() =>
      expect(result.current.undoNotification?.message).toBe("Deleted “First”"),
    );

    await act(() => result.current.undoNotification!.action!.onClick());

    await waitForHookState(async () => {
      const restoredFirst = await loadConversation(first.id);

      expect(restoredFirst?.title).toBe("First");
    });
    await waitForHookState(() =>
      expect(result.current.undoNotification).toBeNull(),
    );
  });

  it("keeps the record and shows a retryable error when the restore save fails", async () => {
    // A failed save must NOT lose the conversation: the DB row was already
    // deleted, so the stack is its only copy. The banner turns into an error and
    // the record stays put so the user can retry.
    vi.mocked(saveConversation).mockRejectedValueOnce(
      new DOMException("full", "QuotaExceededError"),
    );
    const refreshList = vi.fn().mockResolvedValue(undefined);
    const { result } = renderHook(() => useUndoDelete());

    result.current.setRefreshList(refreshList);
    const record = makeRecord({ title: "Keep me" });

    await act(() => result.current.pushDeleted(record));
    // onClick fires `void undo()`, so wait for the rejected save to flush.
    await undoIntoError(result);
    expect(result.current.undoNotification?.message).toMatch(
      /storage is full/i,
    );
    expect(result.current.undoNotification?.action?.label).toBe("Retry");
    expect(refreshList).not.toHaveBeenCalled();
    expect(await loadConversation(record.id)).toBeUndefined();

    // Retry now succeeds (the one-off rejection is consumed): the record is
    // restored and the banner clears.
    await act(() => result.current.undoNotification!.action!.onClick());

    await waitForHookState(async () => {
      expect(await loadConversation(record.id)).toBeDefined();
    });
    await waitForHookState(() =>
      expect(result.current.undoNotification).toBeNull(),
    );
    expect(refreshList).toHaveBeenCalled();
  });

  it("ignores a second undo click while the first restore is still saving", async () => {
    // Double-clicking Undo must not fire two concurrent restores of the same
    // record: the in-flight guard drops the second click.
    const [savePending, releaseSave] = openGate();

    vi.mocked(saveConversation).mockReturnValueOnce(savePending as never);

    const { result, refreshList } = await setupWithDeleted("Once");

    const click = result.current.undoNotification!.action!.onClick;

    await act(async () => {
      click(); // enters, arms the guard, awaits the pending save
      click(); // guard bails before a second save
      await Promise.resolve();
    });

    // Only one save attempt despite two clicks.
    expect(vi.mocked(saveConversation)).toHaveBeenCalledTimes(1);

    await act(async () => {
      releaseSave();
      await Promise.resolve();
    });

    await waitForHookState(() =>
      expect(result.current.undoNotification).toBeNull(),
    );
    expect(refreshList).toHaveBeenCalledTimes(1);
  });

  it("clears a prior restore error when a new deletion is pushed", async () => {
    vi.mocked(saveConversation).mockRejectedValueOnce(new Error("boom"));
    const { result } = renderHook(() => useUndoDelete());

    await act(() => result.current.pushDeleted(makeRecord({ title: "First" })));
    await undoIntoError(result);

    await act(() =>
      result.current.pushDeleted(makeRecord({ title: "Second" })),
    );

    // A fresh deletion resets the banner to a normal warning.
    expect(result.current.undoNotification?.type).toBe("warning");
    expect(result.current.undoNotification?.message).toBe("Deleted “Second”");
    expect(result.current.undoNotification?.action?.label).toBe("Undo");
  });

  it("dismiss drops all pending undos without restoring", async () => {
    const { result } = renderHook(() => useUndoDelete());

    await act(() => result.current.pushDeleted(makeRecord({ title: "A" })));
    await act(() => result.current.pushDeleted(makeRecord({ title: "B" })));

    await act(() => result.current.dismissUndoNotification());

    expect(result.current.undoNotification).toBeNull();
  });

  it("undo is a no-op when the stack was emptied before a stale click fires", async () => {
    const { result, refreshList } = await setupWithDeleted("Gone");

    // Capture the banner's undo handler, then dismiss so the stack is empty.
    const staleUndo = result.current.undoNotification!.action!.onClick;

    await act(() => result.current.dismissUndoNotification());

    // Firing the captured handler now must bail on the empty stack.
    await act(async () => {
      staleUndo();
      await Promise.resolve();
    });

    expect(vi.mocked(saveConversation)).not.toHaveBeenCalled();
    expect(refreshList).not.toHaveBeenCalled();
  });

  it("caps retained history at 10 deletions", async () => {
    const { result } = renderHook(() => useUndoDelete());
    const records = Array.from({ length: 12 }, (_, i) =>
      makeRecord({ title: `conv-${i}` }),
    );

    for (const record of records) {
      await act(() => result.current.pushDeleted(record));
    }

    // Undo all retained records; only the last 10 should be restorable.
    for (let i = 0; i < 12; i++) {
      const notif = result.current.undoNotification;

      if (!notif) {
        break;
      }

      await act(() => notif.action!.onClick());
      await waitForHookState(() =>
        expect(result.current.undoNotification).not.toBe(notif),
      );
    }

    // The two oldest were evicted from the in-memory stack, never restored.
    expect(await loadConversation(records[0]!.id)).toBeUndefined();
    expect(await loadConversation(records[1]!.id)).toBeUndefined();
    expect(await loadConversation(records[2]!.id)).toBeDefined();
    expect(await loadConversation(records[11]!.id)).toBeDefined();
  });
});
