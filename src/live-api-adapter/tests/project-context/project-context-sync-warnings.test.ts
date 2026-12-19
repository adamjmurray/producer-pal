// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// What the model is told when a project-context backup goes wrong, and which
// answers from Node say nothing. The warning text is the instruction the model
// passes on to the user, so it is checked whole.

import { beforeEach, describe, expect, it, vi } from "vitest";
import * as contextSync from "#src/live-api-adapter/project-context-sync.ts";
import {
  SAVED_PATH,
  mockRequestNode,
  mockSyncResult,
  mockWarn,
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
  contextSync.resetProjectContextSyncMemo();
  setFilePath(SAVED_PATH);
});

describe("answers that need no warning", () => {
  it("copes with an answer that carries no result", async () => {
    mockRequestNode.mockResolvedValueOnce({ success: true });

    expect(
      await contextSync.syncProjectContextBackup("Genre: jungle"),
    ).toBeNull();
    expect(mockWarn).not.toHaveBeenCalled();
  });

  it.each(["backup", "clear", "none"] as const)(
    "stays quiet when Node reports %s",
    async (action) => {
      mockSyncResult(action);

      expect(
        await contextSync.syncProjectContextBackup("Genre: jungle"),
      ).toBeNull();
      expect(mockWarn).not.toHaveBeenCalled();
    },
  );
});

describe("warnings", () => {
  it("passes on why a sync failed", async () => {
    mockRequestNode.mockResolvedValueOnce({ success: false, error: "boom" });

    await contextSync.syncProjectContextBackup("Genre: jungle");

    expect(mockWarn).toHaveBeenCalledExactlyOnceWith(
      "Project context backup sync failed: boom",
    );
  });

  it("says a context too large for one message won't survive an upgrade", async () => {
    mockRequestNode.mockResolvedValueOnce({
      success: false,
      error: "too large",
      tooLarge: true,
    });

    await contextSync.syncProjectContextBackup("x".repeat(40_000));

    expect(mockWarn).toHaveBeenCalledExactlyOnceWith(
      "The project context is too large to back up beside the Live Set " +
        "(Max messages are capped at about 30 KB). It is safe in the device, " +
        "but won't survive a device upgrade. Tell the user to shorten it.",
    );
  });

  it("says a backup that couldn't be saved won't survive an upgrade", async () => {
    mockSyncResult("failed");

    await contextSync.syncProjectContextBackup("Genre: jungle");

    expect(mockWarn).toHaveBeenCalledExactlyOnceWith(
      "Could not save the project context backup beside the Live Set " +
        "(the Live project folder may be read-only). The context is safe " +
        "in the device, but won't survive a device upgrade. Tell the user.",
    );
  });

  // Whitespace only counts as emptied, so it was a clear, not a save.
  it("says how to finish a clear that couldn't delete the backup", async () => {
    mockSyncResult("failed");

    await contextSync.syncProjectContextBackup("  \n");

    expect(mockWarn).toHaveBeenCalledExactlyOnceWith(
      "Could not delete the project context backup beside the Live Set, " +
        "so a device reload will restore the context that was just " +
        "cleared. Tell the user to delete " +
        '"Producer Pal Project Context.md" by hand.',
    );
  });

  it("says a skipped write is safe in the device and what to check", async () => {
    contextSync.noteProjectContextLoaded("Genre: house");
    mockSyncResult("unreadable");

    await contextSync.backupProjectContextOnEdit("Genre: jungle");

    expect(mockWarn).toHaveBeenCalledExactlyOnceWith(
      "Could not read the project context backup beside the Live Set, so it " +
        "was left alone rather than risk burying notes shared with the other " +
        "Sets in the folder. The context is safe in the device, but won't " +
        'survive a device upgrade. Tell the user to check that "Producer Pal ' +
        'Project Context.md" in their Live project folder is readable.',
    );
  });

  it("says a restore that couldn't read the backup will be retried", async () => {
    mockSyncResult("unreadable");

    await contextSync.syncProjectContextBackup("");

    expect(mockWarn).toHaveBeenCalledExactlyOnceWith(
      "Could not read the project context backup beside the Live Set, so the " +
        "saved context was not restored into the device. Tell the user to check " +
        'that "Producer Pal Project Context.md" in their Live project folder is ' +
        "readable; the restore retries on the next tool call.",
    );
  });

  // Whitespace only is an empty param, so it is still the restore that is owed.
  it("treats a whitespace-only param as the restore that is owed", async () => {
    mockSyncResult("unreadable");

    await contextSync.syncProjectContextBackup(" \n ");

    expect(mockWarn).toHaveBeenCalledExactlyOnceWith(
      expect.stringContaining("saved context was not restored"),
    );

    mockSyncResult("restore", "Genre: jungle");

    expect(await contextSync.syncProjectContextBackup(" \n ")).toBe(
      "Genre: jungle",
    );
  });
});

describe("a whitespace-only param once the restore is spent", () => {
  it("is left alone while the wipe question is open", async () => {
    // An edit before the first tool call spends the restore without answering
    // whether the device came up wiped.
    mockSyncResult("none");
    await contextSync.backupProjectContextOnEdit("X");
    mockRequestNode.mockClear();

    expect(await contextSync.syncProjectContextBackup("   ")).toBeNull();
    expect(mockRequestNode).not.toHaveBeenCalled();
  });
});
