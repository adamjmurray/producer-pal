// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  readSavedConversation,
  type SavedConversation,
  writeSavedConversation,
} from "#evals/conversations/saved-conversation.ts";

describe("saved conversations", () => {
  let dir = "";

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "ppal-conv-"));
  });

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  it("round-trips, creating the folder", async () => {
    const path = join(dir, "conversations", "trial.json");
    const saved: SavedConversation = {
      version: 1,
      provider: "local",
      model: "m",
      config: { notation: "barbeat" },
      messages: [{ role: "user", content: "hi" }],
    };

    await writeSavedConversation(path, saved);

    expect(await readSavedConversation(path)).toStrictEqual(saved);
  });

  it("refuses a file that isn't a saved conversation", async () => {
    const path = join(dir, "result.json");

    writeFileSync(path, JSON.stringify({ scenarioId: "s", turns: [] }));

    await expect(readSavedConversation(path)).rejects.toThrow(
      /not a saved eval conversation/,
    );
  });
});
