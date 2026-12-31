// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

// The files a request attaches ride beside the text, so the model never reads
// the list and Node knows what to append.

import { describe, expect, it, vi } from "vitest";
import {
  MAX_CHUNK_SIZE,
  MAX_CHUNKS,
  reassembleChunks,
} from "#src/shared/mcp-responses.ts";

vi.mock(import("#src/live-api-adapter/project-context-sync.ts"), () => ({
  backupProjectContextOnEdit: vi.fn(),
  noteProjectContextLoaded: vi.fn(),
  syncProjectContextBackup: vi.fn(),
  resetProjectContextSyncMemo: vi.fn(),
}));

vi.mock(import("#src/tools/clip/read/read-clip.ts"), () => ({
  readClip: vi.fn(),
}));

const { readClip } = await import("#src/tools/clip/read/read-clip.ts");
const { mcp_request } =
  await import("#src/live-api-adapter/live-api-adapter.ts");

/**
 * Run a read that attaches one file.
 * @param requestId - The request
 * @param name - The clip's name in the result
 * @returns The payload sent to Node
 */
async function readWithFile(requestId: string, name: string): Promise<object> {
  vi.mocked(readClip).mockImplementation(async (_args, context) => {
    context!.audioFiles = ["/takes/a.wav"];

    return { id: "1", type: "audio", name };
  });
  await mcp_request(requestId, "ppal-read-clip", "{}");

  const call = vi
    .mocked(outlet)
    .mock.calls.find(
      (args) => args[1] === "mcp_response" && args[2] === requestId,
    );

  return JSON.parse(reassembleChunks(call!.slice(3))) as object;
}

describe("audioFiles sidecar", () => {
  it("rides beside the text, not in it", async () => {
    const payload = await readWithFile("req-audio", "take");

    expect(payload).toStrictEqual(
      expect.objectContaining({ audioFiles: ["/takes/a.wav"] }),
    );
    expect(
      JSON.stringify((payload as { content: unknown }).content),
    ).not.toContain("/takes/a.wav");
  });

  it("is dropped with a result too large to send", async () => {
    const payload = await readWithFile(
      "req-huge",
      "x".repeat(MAX_CHUNK_SIZE * MAX_CHUNKS),
    );

    expect(payload).toStrictEqual(expect.objectContaining({ isError: true }));
    expect(payload).not.toHaveProperty("audioFiles");
  });
});
