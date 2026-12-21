// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import {
  loadConversation,
  resetDbCache,
  saveConversation,
} from "#webui/lib/conversation-db";
import {
  exportConversation,
  importConversations,
} from "#webui/lib/conversation-transfer";
import { createTestRecord } from "#webui/test-utils/conversation-test-helpers";

describe("message creation time", () => {
  beforeEach(async () => {
    await resetDbCache();
  });

  it("survives save and restore", async () => {
    await saveConversation(
      createTestRecord({
        id: "a",
        messages: [
          { role: "user", content: "hi", createdAt: 111 },
          { role: "assistant", content: "hello" },
        ],
      }),
    );

    const restored = await loadConversation("a");

    expect(restored?.messages.map((m) => m.createdAt)).toStrictEqual([
      111,
      undefined,
    ]);
  });

  it("survives export and import, and a bad value is dropped", async () => {
    await saveConversation(
      createTestRecord({
        id: "a",
        messages: [{ role: "user", content: "hi", createdAt: 222 }],
      }),
    );
    const { json } = await exportConversation("a");
    const exported = JSON.parse(json) as {
      conversations: { id: string; messages: unknown[] }[];
    };

    exported.conversations[0]!.id = "b";
    exported.conversations.push({
      id: "c",
      messages: ["yesterday", null, 0, -5, 1e20].map((createdAt) => ({
        role: "user",
        content: "hi",
        createdAt,
      })),
      createdAt: 1,
    } as never);
    await importConversations(JSON.stringify(exported));

    const kept = await loadConversation("b");
    const dropped = await loadConversation("c");

    expect(kept?.messages[0]?.createdAt).toBe(222);
    expect(dropped?.messages.map((m) => m.createdAt)).toStrictEqual(
      Array(5).fill(undefined),
    );
  });
});
