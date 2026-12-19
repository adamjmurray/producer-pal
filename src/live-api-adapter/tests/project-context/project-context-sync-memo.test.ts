// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// What the sync remembers between tool calls: when an unsaved set makes it
// forget, and what a device load starts out believing.

import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  backupProjectContextOnEdit,
  noteProjectContextLoaded,
  resetProjectContextSyncMemo,
  syncProjectContextBackup,
} from "#src/live-api-adapter/project-context-sync.ts";
import {
  SAVED_PATH,
  mockRequestNode,
  mockSyncResult,
  setFilePath,
} from "./project-context-sync-test-helpers.ts";

vi.mock(
  import("#src/live-api-adapter/protocols/node-request-v8-protocol.ts"),
  () => ({
    requestNode: vi.fn(),
  }),
);

vi.mock(import("#src/shared/max/v8-max-console.ts"), () => ({
  maxLog: vi.fn(),
  info: vi.fn(),
  emitWarning: vi.fn(),
  maxError: vi.fn(),
}));

beforeEach(() => {
  vi.clearAllMocks();
  resetProjectContextSyncMemo();
});

describe("a set that goes unsaved and is saved again", () => {
  it("syncs again at the same path with the same content", async () => {
    setFilePath(SAVED_PATH);
    mockSyncResult("backup");
    await syncProjectContextBackup("Genre: jungle");

    setFilePath(null);
    await syncProjectContextBackup("Genre: jungle");
    setFilePath(SAVED_PATH);
    mockSyncResult("backup");
    await syncProjectContextBackup("Genre: jungle");

    expect(mockRequestNode).toHaveBeenCalledTimes(2);
  });

  it("backs up an edit again at the same path with the same content", async () => {
    noteProjectContextLoaded("Genre: house");
    setFilePath(SAVED_PATH);
    mockSyncResult("backup");
    await backupProjectContextOnEdit("Genre: jungle");

    setFilePath(null);
    await backupProjectContextOnEdit("Genre: jungle");
    setFilePath(SAVED_PATH);
    mockSyncResult("backup");
    await backupProjectContextOnEdit("Genre: jungle");

    expect(mockRequestNode).toHaveBeenCalledTimes(2);
  });
});

// Every other test resets the memo first, so none sees how it starts.
describe("a device that has just loaded", () => {
  async function freshModules() {
    vi.resetModules();

    const sync = await import("#src/live-api-adapter/project-context-sync.ts");
    const protocol =
      await import("#src/live-api-adapter/protocols/node-request-v8-protocol.ts");
    const maxConsole = await import("#src/shared/max/v8-max-console.ts");

    return {
      sync,
      requestNode: vi.mocked(protocol.requestNode),
      warn: vi.mocked(maxConsole.emitWarning),
    };
  }

  it("lets its first sync restore", async () => {
    const { sync, requestNode } = await freshModules();

    setFilePath(SAVED_PATH);
    requestNode.mockResolvedValueOnce({
      success: true,
      result: { action: "none" },
    });
    await sync.syncProjectContextBackup("");

    expect(requestNode).toHaveBeenCalledWith(
      "projectContext.sync",
      expect.objectContaining({ allowRestore: true }),
    );
  });

  it("is ruled out as wiped by its first completed sync", async () => {
    const { sync, requestNode } = await freshModules();

    setFilePath(SAVED_PATH);
    requestNode.mockResolvedValue({
      success: true,
      result: { action: "none" },
    });
    await sync.syncProjectContextBackup("Genre: jungle");
    await sync.backupProjectContextOnEdit("");

    expect(requestNode).toHaveBeenLastCalledWith(
      "projectContext.sync",
      expect.objectContaining({ content: "", isEdit: true }),
    );
  });

  it("warns the first time its backup can't be read", async () => {
    const { sync, requestNode, warn } = await freshModules();

    setFilePath(SAVED_PATH);
    requestNode.mockResolvedValueOnce({
      success: true,
      result: { action: "unreadable" },
    });
    await sync.syncProjectContextBackup("");

    expect(warn).toHaveBeenCalledTimes(1);
  });
});
