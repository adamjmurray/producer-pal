// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { type Interface } from "node:readline";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { localContextLength } from "#evals/shared/local-context/local-context-length.ts";
import { runChat } from "../chat.ts";
import { createMcpTools } from "../mcp.ts";

const { closeMcpMock, runModelTurnMock } = vi.hoisted(() => ({
  closeMcpMock: vi.fn(async () => {}),
  runModelTurnMock: vi.fn(),
}));

vi.mock(import("../provider.ts"), () => ({
  createProviderModel: vi.fn() as never,
}));
vi.mock(import("../mcp.ts"), () => ({
  createMcpTools: vi.fn(async () => ({
    tools: {},
    mcpClient: { close: closeMcpMock },
    erroredToolCallIds: new Set<string>(),
  })) as never,
}));
vi.mock(import("#evals/shared/local-context/local-context-length.ts"), () => ({
  localContextLength: vi.fn(async () => undefined),
}));
vi.mock(import("../shared/model-turn.ts"), () => ({
  runModelTurn: runModelTurnMock as never,
}));
vi.mock(import("../shared/readline.ts"), async (importOriginal) => ({
  ...(await importOriginal()),
  createReadline: vi.fn(() => ({
    close: vi.fn(),
  })) as unknown as () => Interface,
}));

describe("runChat", () => {
  beforeEach(() => {
    vi.spyOn(console, "log").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(process.stdout, "write").mockImplementation(() => true);
  });

  afterEach(() => {
    process.exitCode = undefined;
    vi.restoreAllMocks();
  });

  it("returns with a failing exit code on an error, so the caller can still clean up", async () => {
    const exit = vi.spyOn(process, "exit");

    runModelTurnMock.mockRejectedValue(new Error("boom"));

    await runChat("", {
      provider: "local",
      model: "m",
      sequence: ["hi"],
    });

    expect(exit).not.toHaveBeenCalled();
    expect(process.exitCode).toBe(1);
    expect(closeMcpMock).toHaveBeenCalled();
    expect(console.error).toHaveBeenCalledWith("Error:", "boom");
  });

  describe("on a turn that succeeds", () => {
    beforeEach(() => {
      runModelTurnMock.mockResolvedValue({
        turnResult: { text: "" },
        stepUsages: [],
        lastUsage: undefined,
        responseMessages: [],
      });
    });

    it("bounds the output cap by the local model's context length", async () => {
      vi.mocked(localContextLength).mockResolvedValueOnce(32768);

      await runChat("", { provider: "local", model: "m", sequence: ["hi"] });

      expect(localContextLength).toHaveBeenLastCalledWith(
        "local",
        "m",
        undefined,
      );
      expect(runModelTurnMock).toHaveBeenLastCalledWith(
        expect.objectContaining({ contextLength: 32768 }),
      );
    });

    it("connects through a resume's MCP url", async () => {
      await runChat(
        "",
        { provider: "local", model: "m", sequence: ["hi"] },
        {
          messages: [],
          mcpUrl: "http://127.0.0.1:5555/mcp",
          save: async () => {},
        },
      );

      expect(createMcpTools).toHaveBeenLastCalledWith(
        "http://127.0.0.1:5555/mcp",
      );
    });

    it("connects to the real server otherwise", async () => {
      await runChat("", { provider: "local", model: "m", sequence: ["hi"] });

      expect(createMcpTools).toHaveBeenLastCalledWith(undefined);
    });
  });
});
