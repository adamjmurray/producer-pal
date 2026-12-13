// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  countVibeSteps,
  parseVibeStream,
  vibeJudgeArgs,
  vibeTurnArgs,
} from "../vibe-protocol.ts";

const SESSION = "08cdd5af-c9dc-df94-c9a9-291860e581cc";
const TOOL = "mcp_producer_pal_eval.ppal_read_scene";

/**
 * Build a journal entry as `vibe --output streaming` writes it.
 *
 * @param id - The entry's id
 * @param fields - The rest of the entry
 * @returns The entry
 */
function entry(id: string, fields: Record<string, unknown>): unknown {
  return { id, sessionId: SESSION, ...fields };
}

/**
 * Build an `effect` entry for a tool call.
 *
 * @param id - The entry's id
 * @param toolName - Vibe's name for the tool
 * @param input - Tool arguments
 * @param state - The entry's `state`
 * @returns The entry
 */
function effect(
  id: string,
  toolName: string,
  input: unknown,
  state: Record<string, unknown>,
): unknown {
  return entry(id, {
    type: "effect",
    detail: { toolName, kind: "tool", input },
    state,
  });
}

/**
 * Build an assistant message entry.
 *
 * @param id - The entry's id
 * @param text - The reply text
 * @returns The entry
 */
function assistant(id: string, text: string): unknown {
  return entry(id, {
    type: "message",
    role: "assistant",
    content: [{ type: "text", text }],
  });
}

/**
 * Serialize entries as the JSONL Vibe streams on stdout.
 *
 * @param entries - Entries to emit, in order
 * @returns Newline-delimited JSON
 */
function jsonl(entries: unknown[]): string {
  return entries.map((item) => JSON.stringify(item)).join("\n");
}

const USER = entry("user-1", {
  type: "message",
  role: "user",
  content: [{ type: "text", text: "Read scene s0." }],
});
const LOOKUP = effect(
  "effect-lookup",
  "search_tool_functions",
  { mode: "best_match" },
  { status: "completed", output: { mode: "best_match", toolCount: 1 } },
);

describe("vibe argv", () => {
  const input = {
    instructions: "Be helpful.",
    instructionsFile: "/tmp/x/instructions.md",
    model: "mistral-large-4",
    mcpUrl: "http://localhost:3350/mcp",
    preparedArgs: ["--trust", "--enabled-tools", "producer_pal_eval_*"],
  };
  const base = [
    "-p",
    "--output",
    "streaming",
    "--system-prompt-file",
    "/tmp/x/instructions.md",
    "--auto-approve",
    "--trust",
    "--enabled-tools",
    "producer_pal_eval_*",
  ];

  it("starts a session with the model and thinking level", () => {
    expect(vibeTurnArgs({ ...input, effort: "low" })).toStrictEqual([
      ...base,
      "--model",
      "mistral-large-4",
      "--thinking",
      "low",
    ]);
  });

  // Vibe exits with an error when either flag is passed on a resume.
  it("resumes without the model or thinking level", () => {
    expect(
      vibeTurnArgs({ ...input, effort: "low", resumeSessionId: SESSION }),
    ).toStrictEqual([...base, "--resume", SESSION]);
  });

  it("never resumes a judge call", () => {
    expect(vibeJudgeArgs(input)).toStrictEqual([
      ...base,
      "--model",
      "mistral-large-4",
    ]);
  });
});

describe("parseVibeStream", () => {
  let dir: string | undefined;

  afterEach(async () => {
    if (dir != null) {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it("parses text, reasoning, MCP calls and the session id", () => {
    const stdout = jsonl([
      USER,
      entry("reasoning-1", { type: "reasoning", text: "Find the tool." }),
      LOOKUP,
      effect(
        "effect-1",
        TOOL,
        { path: "s0" },
        {
          status: "completed",
          output: {
            type: "success",
            content: [
              { type: "text", text: '{"id":"9","name":"1"}' },
              { type: "text", text: "WARNING: heads up" },
            ],
          },
        },
      ),
      assistant("assistant-1", "Scene s0 is 1."),
    ]);

    expect(parseVibeStream(stdout)).toStrictEqual({
      text: "Scene s0 is 1.",
      toolCalls: [
        {
          name: "ppal-read-scene",
          args: { path: "s0" },
          result: '{"id":"9","name":"1"}',
          warnings: ["WARNING: heads up"],
          isError: false,
        },
      ],
      sessionId: SESSION,
      reasoningText: "Find the tool.",
    });
  });

  it("marks a failed call as an error", () => {
    const message = 'Error: nothing at path "s99"';
    const stdout = jsonl([
      effect(
        "effect-1",
        TOOL,
        { path: "s99" },
        {
          status: "failed",
          error: { message, code: "mcp_tool_error" },
          output: {
            type: "failure",
            content: [{ type: "text", text: message }],
          },
        },
      ),
    ]);

    expect(parseVibeStream(stdout).toolCalls).toStrictEqual([
      {
        name: "ppal-read-scene",
        args: { path: "s99" },
        result: `ERROR: ${message}`,
        isError: true,
      },
    ]);
  });

  it("uses the error message when a failed call has no content", () => {
    const stdout = jsonl([
      effect(
        "effect-1",
        TOOL,
        {},
        {
          status: "failed",
          error: { message: "Tool execution denied by approval policy" },
          output: { type: "failure", content: [] },
        },
      ),
    ]);

    expect(parseVibeStream(stdout).toolCalls[0]?.result).toBe(
      "ERROR: Tool execution denied by approval policy",
    );
  });

  it("records one call for an entry written again as it settles", () => {
    const stdout = jsonl([
      effect("effect-1", TOOL, { path: "s0" }, { status: "running" }),
      effect(
        "effect-1",
        TOOL,
        { path: "s0" },
        {
          status: "completed",
          output: { type: "success", content: [{ type: "text", text: "{}" }] },
        },
      ),
    ]);

    expect(parseVibeStream(stdout).toolCalls).toStrictEqual([
      {
        name: "ppal-read-scene",
        args: { path: "s0" },
        result: "{}",
        isError: false,
      },
    ]);
  });

  it("ignores built-in tools and other MCP servers", () => {
    const stdout = jsonl([
      LOOKUP,
      effect(
        "effect-1",
        "file_system.bash",
        { command: "ls" },
        { status: "failed" },
      ),
      effect(
        "effect-2",
        "mcp_producer_pal.ppal_connect",
        {},
        { status: "completed" },
      ),
    ]);

    expect(parseVibeStream(stdout).toolCalls).toStrictEqual([]);
  });

  it("reads the turn's usage from the export file", async () => {
    dir = await mkdtemp(join(tmpdir(), "vibe-protocol-test-"));
    await mkdir(join(dir, "export"));
    await writeFile(
      join(dir, "export", "export.json"),
      JSON.stringify({
        usage: {
          input_tokens: 12585,
          output_tokens: 157,
          cached_input_tokens: 12288,
        },
      }),
    );

    expect(parseVibeStream(jsonl([USER]), dir).usage).toStrictEqual({
      inputTokens: 12585,
      outputTokens: 157,
      cacheReadTokens: 12288,
    });
  });

  it("reports no usage when the export file is missing or has none", async () => {
    dir = await mkdtemp(join(tmpdir(), "vibe-protocol-test-"));

    expect(parseVibeStream(jsonl([USER]), dir).usage).toBeUndefined();

    await mkdir(join(dir, "export"));
    await writeFile(join(dir, "export", "export.json"), "{}");

    expect(parseVibeStream(jsonl([USER]), dir).usage).toBeUndefined();
  });
});

describe("countVibeSteps", () => {
  it("counts a tool call and a reply", () => {
    const call = effect("effect-1", TOOL, {}, { status: "completed" });

    expect(countVibeSteps(call as never)).toBe(1);
    expect(countVibeSteps(assistant("assistant-1", "Done.") as never)).toBe(1);
  });

  it("does not count the user message, reasoning or a tool lookup", () => {
    const reasoning = entry("reasoning-1", { type: "reasoning", text: "Hm." });

    for (const item of [USER, reasoning, LOOKUP]) {
      expect(countVibeSteps(item as never)).toBe(0);
    }
  });
});
