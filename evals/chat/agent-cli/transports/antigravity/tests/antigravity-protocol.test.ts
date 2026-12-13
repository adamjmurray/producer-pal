// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import {
  antigravityJudgeArgs,
  antigravityTurnArgs,
  countAntigravitySteps,
  encodeAntigravityPrompt,
  parseAntigravityStream,
} from "../antigravity-protocol.ts";

const CONVERSATION = "ed69c1a8-474f-44d8-a1fe-081c741e5775";
const SERVER = "producer-pal-eval";
const noSpill = (): undefined => undefined;

/**
 * Build a `step_update` event as `agy` streams it.
 *
 * @param index - The step's index in the conversation
 * @param fields - The rest of the payload
 * @returns The event
 */
function step(index: number, fields: Record<string, unknown>): unknown {
  return {
    event: "step_update",
    step_update: {
      conversation_id: CONVERSATION,
      step_index: index,
      ...fields,
    },
  };
}

/**
 * Build a `tool` step for a `call_mcp_tool` call.
 *
 * @param index - The step's index
 * @param state - ACTIVE, DONE or ERROR
 * @param tool - Server, tool name and arguments
 * @param tool.server - MCP server name
 * @param tool.name - MCP tool name
 * @param tool.args - Tool arguments
 * @param extra - `output` and `error`, when the step has them
 * @returns The event
 */
function mcpStep(
  index: number,
  state: string,
  tool: { server?: string; name: string; args?: unknown },
  extra: Record<string, unknown> = {},
): unknown {
  return step(index, {
    state,
    step_type: "tool",
    tool_name: "call_mcp_tool",
    tool_info: {
      name: "call_mcp_tool",
      parameters: {
        Arguments: tool.args ?? {},
        ServerName: tool.server ?? SERVER,
        ToolName: tool.name,
      },
      ...extra,
    },
  });
}

/**
 * Build a finished generation step.
 *
 * @param index - The step's index
 * @param usage - Raw token counters
 * @param text - The final text delta, if the step wrote any
 * @returns The event
 */
function responseDone(
  index: number,
  usage: Record<string, number>,
  text?: string,
): unknown {
  return step(index, {
    state: "DONE",
    step_type: "agent_response",
    duration_seconds: 2,
    usage,
    ...(text != null ? { text_delta: text } : {}),
  });
}

/**
 * Build the closing `result` event.
 *
 * @param fields - Overrides for the payload
 * @returns The event
 */
function result(fields: Record<string, unknown> = {}): unknown {
  return {
    event: "result",
    result: {
      conversation_id: CONVERSATION,
      status: "SUCCESS",
      response: "",
      // Cumulative over the conversation, so the parser must not use it.
      usage: { input_tokens: 99999, output_tokens: 99999 },
      ...fields,
    },
  };
}

/**
 * Serialize events as the JSONL `agy` streams on stdout.
 *
 * @param events - Events to emit, in order
 * @returns Newline-delimited JSON
 */
function jsonl(events: unknown[]): string {
  return events.map((event) => JSON.stringify(event)).join("\n");
}

const INIT = {
  event: "init",
  conversation_id: CONVERSATION,
  init: { model: "gemini-4-hydrogen", tools: ["call_mcp_tool"] },
};

describe("antigravity argv", () => {
  const input = {
    instructions: "Be helpful.",
    instructionsFile: "/tmp/x/instructions.md",
    model: "gemini-4-hydrogen",
    mcpUrl: "http://localhost:3350/mcp",
    preparedArgs: [
      "--agent",
      "producer-pal-eval",
      "--settings",
      "/tmp/x/s.json",
    ],
  };

  it("reads the prompt from stdin and keeps the prepared isolation", () => {
    expect(antigravityTurnArgs(input)).toStrictEqual([
      "--agent",
      "producer-pal-eval",
      "--settings",
      "/tmp/x/s.json",
      "--input-format",
      "stream-json",
      "--output-format",
      "stream-json",
      "--model",
      "gemini-4-hydrogen",
      "--disable-slash-commands",
    ]);
  });

  it("adds the effort and resumes a conversation", () => {
    const args = antigravityTurnArgs({
      ...input,
      effort: "high",
      resumeSessionId: CONVERSATION,
    });

    expect(args.slice(-4)).toStrictEqual([
      "--effort",
      "high",
      "--conversation",
      CONVERSATION,
    ]);
  });

  it("never resumes a judge call", () => {
    const args = antigravityJudgeArgs({ ...input, effort: "low" });

    expect(args).not.toContain("--conversation");
    expect(args.slice(-2)).toStrictEqual(["--effort", "low"]);
  });

  it("wraps the prompt as one stream-json line", () => {
    expect(encodeAntigravityPrompt('say "hi"\nplease')).toBe(
      '{"event":"user","message":{"content":"say \\"hi\\"\\nplease"}}\n',
    );
  });
});

describe("parseAntigravityStream", () => {
  it("parses text, MCP calls, the conversation id and per-step usage", () => {
    const stdout = jsonl([
      INIT,
      step(0, { state: "DONE", step_type: "user_input" }),
      responseDone(
        1,
        {
          input_tokens: 100,
          output_tokens: 20,
          thinking_tokens: 5,
          cache_read_tokens: 0,
        },
        "Reading the scene.",
      ),
      mcpStep(2, "ACTIVE", { name: "ppal-read-scene", args: { path: "s0" } }),
      mcpStep(
        2,
        "DONE",
        { name: "ppal-read-scene", args: { path: "s0" } },
        { output: '{"id":"9","name":"1"}\nWARNING: heads up' },
      ),
      step(3, {
        state: "ACTIVE",
        step_type: "agent_response",
        text_delta: "Scene ",
      }),
      responseDone(
        3,
        {
          input_tokens: 50,
          output_tokens: 10,
          thinking_tokens: 3,
          cache_read_tokens: 80,
        },
        "s0 is 1.",
      ),
      result({ response: "Scene s0 is 1.", finished_reason: "stop" }),
    ]);

    expect(parseAntigravityStream(stdout, noSpill)).toStrictEqual({
      text: "Reading the scene.\n\nScene s0 is 1.",
      toolCalls: [
        {
          name: "ppal-read-scene",
          args: { path: "s0" },
          result: '{"id":"9","name":"1"}',
          warnings: ["WARNING: heads up"],
          isError: false,
        },
      ],
      sessionId: CONVERSATION,
      finishReason: "stop",
      usage: {
        inputTokens: 150,
        outputTokens: 30,
        cacheReadTokens: 80,
        reasoningTokens: 8,
      },
      // 30 output tokens over two 2-second generations.
      timing: { outputTokensPerSecond: 7.5 },
    });
  });

  it("reads a result too big to inline from the file agy saved it to", () => {
    const stdout = jsonl([
      INIT,
      mcpStep(4, "ACTIVE", { name: "ppal-connect" }),
      mcpStep(4, "DONE", { name: "ppal-connect" }),
      result({ response: "Connected." }),
    ]);
    const reads: unknown[] = [];
    const parsed = parseAntigravityStream(stdout, (conversation, index) => {
      reads.push([conversation, index]);

      return "{connected:true}\n# Skills";
    });

    expect(reads).toStrictEqual([[CONVERSATION, 4]]);
    expect(parsed.toolCalls).toStrictEqual([
      {
        name: "ppal-connect",
        args: {},
        result: "{connected:true}",
        injectedBlocks: ["# Skills"],
        isError: false,
      },
    ]);
    // No text deltas streamed, so the result's response is the reply.
    expect(parsed.text).toBe("Connected.");
  });

  it("leaves the result unset when the saved file is gone", () => {
    const stdout = jsonl([INIT, mcpStep(4, "DONE", { name: "ppal-connect" })]);

    expect(parseAntigravityStream(stdout, noSpill).toolCalls).toStrictEqual([
      { name: "ppal-connect", args: {}, isError: false },
    ]);
  });

  it("marks a failed call as an error", () => {
    const message = 'Error: "s9" does not exist\nWARNING: fallback';
    const stdout = jsonl([
      INIT,
      mcpStep(
        9,
        "ERROR",
        { name: "ppal-read-scene", args: { path: "s9" } },
        { output: message, error: { type: "TOOL_ERROR", message } },
      ),
    ]);

    expect(parseAntigravityStream(stdout, noSpill).toolCalls).toStrictEqual([
      {
        name: "ppal-read-scene",
        args: { path: "s9" },
        result: 'ERROR: Error: "s9" does not exist',
        warnings: ["WARNING: fallback"],
        isError: true,
      },
    ]);
  });

  it("keeps a call the turn was stopped in the middle of", () => {
    const stdout = jsonl([INIT, mcpStep(2, "ACTIVE", { name: "ppal-delete" })]);

    expect(parseAntigravityStream(stdout, noSpill).toolCalls).toStrictEqual([
      { name: "ppal-delete", args: {} },
    ]);
  });

  it("ignores built-in tools and other MCP servers", () => {
    const stdout = jsonl([
      INIT,
      step(6, {
        state: "DONE",
        step_type: "tool",
        tool_info: {
          name: "read_file",
          parameters: { Path: "/x" },
          output: "…",
        },
      }),
      mcpStep(7, "DONE", { server: "producer-pal", name: "ppal-connect" }),
    ]);

    expect(parseAntigravityStream(stdout, noSpill).toolCalls).toStrictEqual([]);
  });

  it("throws the CLI's own error for a failed turn", () => {
    const stdout = jsonl([
      INIT,
      result({ status: "ERROR", error: "invalid model selection" }),
    ]);

    expect(() => parseAntigravityStream(stdout, noSpill)).toThrow(
      "agy CLI error: invalid model selection",
    );
  });

  it("names the status when a failed turn carries no message", () => {
    const stdout = jsonl([INIT, result({ status: "CANCELED" })]);

    expect(() => parseAntigravityStream(stdout, noSpill)).toThrow(
      "agy CLI error: turn ended with status CANCELED",
    );
  });
});

describe("countAntigravitySteps", () => {
  it("counts each finished generation once", () => {
    expect(countAntigravitySteps(responseDone(1, {}) as never)).toBe(1);
  });

  it("does not count text deltas, tool steps or the result", () => {
    const events = [
      step(1, {
        state: "ACTIVE",
        step_type: "agent_response",
        text_delta: "a",
      }),
      mcpStep(2, "DONE", { name: "ppal-connect" }),
      result(),
      INIT,
    ];

    for (const event of events) {
      expect(countAntigravitySteps(event as never)).toBe(0);
    }
  });
});
