// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";

import { toolCallFailed } from "#evals/scenarios/assertions/helpers/turn-tool-calls.ts";
import { scrubAgentCliEnv } from "../../agent-cli-transport.ts";
import {
  CODEX_CLI_TRANSPORT,
  codexJudgeArgs,
  codexTurnArgs,
  countCodexSteps,
  parseCodexStream,
  resolveCodexModel,
} from "./codex-cli-protocol.ts";

/**
 * Assert every sandbox restriction survives on one argv. `evals/**` is excluded
 * from coverage, so these assertions are the only guard against a dropped flag.
 * @param args - Codex CLI arguments to check
 */
function expectRestrictions(args: string[]): void {
  const flat = args.join(" ");

  expect(flat).toContain("--disable shell_tool");
  expect(flat).toContain("--disable unified_exec");
  expect(flat).toContain("--disable multi_agent");
  expect(flat).toContain("--disable apps");
  expect(args).toContain("--ignore-user-config");
  expect(args).toContain("--ignore-rules");
  expect(args).toContain('approval_policy="never"');
  expect(args).toContain('web_search="disabled"');
  expect(args).toContain('sandbox_mode="read-only"');
}

describe("codexTurnArgs", () => {
  const input = {
    instructions: "You are Producer Pal.",
    instructionsFile: "/tmp/instructions.md",
    mcpUrl: "http://localhost:3350/mcp",
    model: "sol",
  };

  it("asks for a detailed reasoning summary so reasoning items are emitted", () => {
    expect(codexTurnArgs(input)).toContain(
      'model_reasoning_summary="detailed"',
    );
  });

  it("builds a restricted initial MCP turn", () => {
    const args = codexTurnArgs(input);

    expect(args.slice(0, 3)).toStrictEqual(["exec", "--sandbox", "read-only"]);
    expect(args).toStrictEqual(
      expect.arrayContaining(["--model", "gpt-6.2-sol"]),
    );
    expectRestrictions(args);
    expect(args).toContain("mcp_servers.producer-pal.required=true");
    expect(args).toContain(
      'mcp_servers.producer-pal.http_headers={ "x-producer-pal-sample-audio" = "false" }',
    );
    expect(args).toContain(
      'mcp_servers.producer-pal.default_tools_approval_mode="approve"',
    );
    // Without both, Codex cuts the Skills out of the connect result.
    expect(args).toContain(
      'mcp_servers.producer-pal.omit_tools_from=["code_mode"]',
    );
    expect(args).toContain(
      "mcp_servers.producer-pal.tools.ppal-connect.output_token_limit=50000",
    );
    expect(args.at(-1)).toBe("-");
  });

  it.each(["", "thread-123"])(
    "turns sample audio on for initial and resumed turns (%s)",
    (resumeSessionId) => {
      const args = codexTurnArgs({
        ...input,
        sampleAudio: true,
        ...(resumeSessionId !== "" ? { resumeSessionId } : {}),
      });

      expect(args).toContain(
        'mcp_servers.producer-pal.http_headers={ "x-producer-pal-sample-audio" = "true" }',
      );
    },
  );

  it("sets no reasoning effort unless asked", () => {
    expect(codexTurnArgs(input).join(" ")).not.toContain("reasoning_effort");
  });

  it.each(["", "resume"])(
    "passes the reasoning effort on initial and resumed turns (%s)",
    (resumeSessionId) => {
      const args = codexTurnArgs({
        ...input,
        effort: "max",
        ...(resumeSessionId !== "" ? { resumeSessionId } : {}),
      });
      const i = args.indexOf('model_reasoning_effort="max"');

      expect(args[i - 1]).toBe("-c");
    },
  );

  it.each(["", "thread-123"])(
    "passes the prepared model catalog on initial and resumed turns (%s)",
    (resumeSessionId) => {
      const catalog = ["-c", 'model_catalog_json="/tmp/s/model-catalog.json"'];
      const args = codexTurnArgs({
        ...input,
        preparedArgs: catalog,
        ...(resumeSessionId !== "" ? { resumeSessionId } : {}),
      });
      const i = args.indexOf(catalog[1]!);

      expect(args[i - 1]).toBe("-c");
      // Before the positionals, where Codex still reads options.
      expect(i).toBeLessThan(args.length - (resumeSessionId === "" ? 1 : 2));
    },
  );

  it("pins resumed turns to every restriction through config", () => {
    const args = codexTurnArgs({ ...input, resumeSessionId: "thread-123" });

    expect(args.slice(0, 2)).toStrictEqual(["exec", "resume"]);
    expect(args).not.toContain("--sandbox");
    expectRestrictions(args);
    expect(args.slice(-2)).toStrictEqual(["thread-123", "-"]);
  });
});

describe("codexJudgeArgs", () => {
  it("runs ephemerally without MCP configuration", () => {
    const args = codexJudgeArgs({
      instructions: "You are a judge.",
      instructionsFile: "/tmp/judge.md",
      model: "luna",
    });

    expect(args).toContain("--ephemeral");
    expect(args).toStrictEqual(
      expect.arrayContaining(["--model", "gpt-6-luna"]),
    );
    expectRestrictions(args);
    expect(args.join(" ")).not.toContain("mcp_servers");
    expect(args.join(" ")).not.toContain("reasoning_effort");
  });

  it("passes the prepared model catalog", () => {
    const args = codexJudgeArgs({
      instructions: "You are a judge.",
      instructionsFile: "/tmp/judge.md",
      model: "luna",
      preparedArgs: ["-c", 'model_catalog_json="/tmp/j/model-catalog.json"'],
    });

    expect(args).toContain('model_catalog_json="/tmp/j/model-catalog.json"');
    expect(args.at(-1)).toBe("-");
  });

  it("passes the judge's reasoning effort", () => {
    const args = codexJudgeArgs({
      instructions: "You are a judge.",
      instructionsFile: "/tmp/judge.md",
      model: "luna",
      effort: "high",
    });
    const i = args.indexOf('model_reasoning_effort="high"');

    expect(args[i - 1]).toBe("-c");
    expectRestrictions(args);
  });
});

describe("resolveCodexModel", () => {
  it("resolves friendly aliases and preserves explicit model ids", () => {
    expect(resolveCodexModel("sol")).toBe("gpt-6.2-sol");
    expect(resolveCodexModel("luna")).toBe("gpt-6-luna");
    expect(resolveCodexModel("gpt-6.2-astra")).toBe("gpt-6.2-astra");
  });
});

describe("scrubAgentCliEnv", () => {
  it("forces Codex subscription auth while preserving other variables", () => {
    const env = scrubAgentCliEnv(
      {
        CODEX_API_KEY: "codex-secret",
        OPENAI_API_KEY: "api-secret",
        OPENAI_KEY: "eval-secret",
        PATH: "/usr/bin",
        EMPTY: undefined,
      },
      CODEX_CLI_TRANSPORT.strippedEnvVars,
    );

    expect(env).toStrictEqual({ PATH: "/usr/bin" });
  });
});

describe("parseCodexStream", () => {
  it("collects text, MCP calls, results, session id and usage", () => {
    // The started and completed events describe the same call, so they share
    // its identity and differ only in what the completion adds.
    const mcpCall = {
      id: "call-1",
      type: "mcp_tool_call",
      server: "producer-pal",
      tool: "ppal-connect",
    };
    const stdout = [
      { type: "thread.started", thread_id: "thread-abc" },
      {
        type: "item.started",
        item: { ...mcpCall, arguments: "{}", status: "in_progress" },
      },
      {
        type: "item.completed",
        item: {
          ...mcpCall,
          arguments: {},
          status: "completed",
          result: { content: [{ type: "text", text: "connected" }] },
        },
      },
      {
        type: "item.completed",
        item: { id: "message-1", type: "agent_message", text: "Connected." },
      },
      {
        type: "turn.completed",
        usage: {
          input_tokens: 100,
          cached_input_tokens: 80,
          output_tokens: 20,
          reasoning_output_tokens: 5,
        },
      },
    ]
      .map((event) => JSON.stringify(event))
      .join("\n");
    const parsed = parseCodexStream(stdout);

    expect(parsed.text).toBe("Connected.");
    expect(parsed.sessionId).toBe("thread-abc");
    // The MCP envelope is unwrapped to its text block, matching what the AI SDK
    // path records — this string reaches the console, reports, and judge prompt.
    expect(parsed.toolCalls).toStrictEqual([
      { name: "ppal-connect", args: {}, result: "connected", isError: false },
    ]);
    expect(parsed.usage).toStrictEqual({
      inputTokens: 100,
      outputTokens: 20,
      cacheReadTokens: 80,
      reasoningTokens: 5,
    });
    // `turn.completed` carries no duration, so the session falls back to the
    // wall clock rather than the transport reporting a rate.
    expect(parsed.timing).toBeUndefined();
  });

  it("keeps reasoning items as reasoning text and reports no finish reason", () => {
    const stdout = [
      { type: "item.completed", item: { type: "reasoning", text: "Plan A." } },
      { type: "item.completed", item: { type: "reasoning", text: "" } },
      { type: "item.completed", item: { type: "reasoning", text: "Plan B." } },
      { type: "item.completed", item: { type: "agent_message", text: "Ok." } },
      { type: "turn.completed", usage: { input_tokens: 1, output_tokens: 1 } },
    ]
      .map((event) => JSON.stringify(event))
      .join("\n");
    const parsed = parseCodexStream(stdout);

    expect(parsed.reasoningText).toBe("Plan A.\n\nPlan B.");
    expect(parsed.text).toBe("Ok.");
    // Codex's event stream names no stop reason, so none is invented.
    expect(parsed).not.toHaveProperty("finishReason");
  });

  it("leaves reasoning text unset when the turn had no reasoning items", () => {
    const stdout = JSON.stringify({
      type: "item.completed",
      item: { type: "agent_message", text: "Ok." },
    });

    expect(parseCodexStream(stdout)).not.toHaveProperty("reasoningText");
  });

  it("pairs an id-less started/completed item into one call", () => {
    const stdout = [
      {
        type: "item.started",
        item: {
          type: "mcp_tool_call",
          tool: "ppal-create-clip",
          arguments: "",
          status: "in_progress",
        },
      },
      {
        type: "item.completed",
        item: {
          type: "mcp_tool_call",
          tool: "ppal-create-clip",
          arguments: { trackIndex: 0 },
          status: "completed",
          result: "created",
        },
      },
    ]
      .map((event) => JSON.stringify(event))
      .join("\n");

    expect(parseCodexStream(stdout).toolCalls).toStrictEqual([
      {
        name: "ppal-create-clip",
        args: { trackIndex: 0 },
        result: "created",
        isError: false,
      },
    ]);
  });

  it("keeps repeat calls to one tool separate", () => {
    const stdout = ["1", "2"]
      .flatMap((sceneIndex) => [
        {
          type: "item.started",
          item: {
            type: "mcp_tool_call",
            tool: "ppal-create-clip",
            status: "in_progress",
          },
        },
        {
          type: "item.completed",
          item: {
            type: "mcp_tool_call",
            tool: "ppal-create-clip",
            arguments: { sceneIndex },
            status: "completed",
          },
        },
      ])
      .map((event) => JSON.stringify(event))
      .join("\n");

    expect(parseCodexStream(stdout).toolCalls).toStrictEqual([
      { name: "ppal-create-clip", args: { sceneIndex: "1" }, isError: false },
      { name: "ppal-create-clip", args: { sceneIndex: "2" }, isError: false },
    ]);
  });

  it("refreshes args when the started event reported none", () => {
    const stdout = [
      {
        type: "item.started",
        item: {
          id: "call-1",
          type: "mcp_tool_call",
          tool: "ppal-update-clip",
          arguments: {},
          status: "in_progress",
        },
      },
      {
        type: "item.completed",
        item: {
          id: "call-1",
          type: "mcp_tool_call",
          tool: "ppal-update-clip",
          arguments: { ids: "1/1" },
          status: "completed",
        },
      },
    ]
      .map((event) => JSON.stringify(event))
      .join("\n");

    expect(parseCodexStream(stdout).toolCalls).toStrictEqual([
      { name: "ppal-update-clip", args: { ids: "1/1" }, isError: false },
    ]);
  });

  it("falls back to JSON for a result carrying no text block", () => {
    const stdout = JSON.stringify({
      type: "item.completed",
      item: {
        id: "call-1",
        type: "mcp_tool_call",
        tool: "ppal-connect",
        arguments: {},
        status: "completed",
        result: { content: [{ type: "image", data: "…" }] },
      },
    });

    expect(parseCodexStream(stdout).toolCalls[0]?.result).toBe(
      JSON.stringify({ content: [{ type: "image", data: "…" }] }),
    );
  });

  // The bug this pins: unwrapping to the payload block dropped the relayed
  // `WARNING:` blocks that follow it, so the device scenarios' acceptance
  // checks — which grade on whether the engine warn-and-skipped — saw a clean
  // result and passed no matter what the engine did.
  it("keeps the relayed WARNING blocks beside the payload", () => {
    const stdout = JSON.stringify({
      type: "item.completed",
      item: {
        id: "call-1",
        type: "mcp_tool_call",
        tool: "ppal-update-device",
        arguments: {},
        status: "completed",
        result: {
          content: [
            { type: "text", text: '{"id":"device1"}' },
            {
              type: "text",
              text: 'WARNING: move target at path "t9/d0" does not exist',
            },
          ],
        },
      },
    });

    expect(parseCodexStream(stdout).toolCalls).toStrictEqual([
      {
        name: "ppal-update-device",
        args: {},
        result: '{"id":"device1"}',
        warnings: ['WARNING: move target at path "t9/d0" does not exist'],
        isError: false,
      },
    ]);
  });

  // A paged ppal-connect answers in prose, which grading would read as an error
  // without the flag. Codex reports an error result as `failed`.
  it("records a completed call as a success, prose result and all", () => {
    const stdout = JSON.stringify({
      type: "item.completed",
      item: {
        id: "call-1",
        type: "mcp_tool_call",
        tool: "ppal-connect",
        arguments: { page: 2 },
        status: "completed",
        result: {
          content: [{ type: "text", text: "(Connecting: part 2 of 4)" }],
        },
      },
    });
    const [call] = parseCodexStream(stdout).toolCalls;

    expect(call?.isError).toBe(false);
    expect(call != null && toolCallFailed(call)).toBe(false);
  });

  it("records a failed MCP result without failing the whole turn", () => {
    const stdout = JSON.stringify({
      type: "item.completed",
      item: {
        id: "call-1",
        type: "mcp_tool_call",
        tool: "ppal-connect",
        arguments: {},
        status: "failed",
        error: { message: "connection refused" },
      },
    });

    expect(parseCodexStream(stdout).toolCalls[0]).toStrictEqual({
      name: "ppal-connect",
      args: {},
      result: "ERROR: connection refused",
      isError: true,
    });
  });

  // Captured from a real `codex exec --json` run against the device: a tool that
  // throws comes back as `status: "failed"` with the message already in the
  // result's first text block and `error: null`. So the `ERROR:` fallback below
  // is for the no-result case (transport-level failure) only, and a failed call
  // never loses its message.
  it("keeps the message a failed call carries in its own result", () => {
    const stdout = JSON.stringify({
      type: "item.completed",
      item: {
        id: "item_0",
        type: "mcp_tool_call",
        tool: "ppal-read-track",
        arguments: { trackIndex: 999 },
        result: {
          content: [
            {
              type: "text",
              text: "Error: trackIndex 999 does not exist",
            },
          ],
        },
        error: null,
        status: "failed",
      },
    });

    expect(parseCodexStream(stdout).toolCalls[0]?.result).toBe(
      "Error: trackIndex 999 does not exist",
    );
  });

  // Also captured live. An update tool that warn-and-skips reports `completed`
  // with an empty payload — the refusal is only in the WARNING block. Nothing is
  // dropped here, but the payload alone reads as a clean no-op, so anything
  // grading these calls has to read `warnings`, not just `result`.
  it("keeps the WARNING when the payload is an empty success", () => {
    const stdout = JSON.stringify({
      type: "item.completed",
      item: {
        id: "item_0",
        type: "mcp_tool_call",
        tool: "ppal-update-clip",
        arguments: { path: "t0/s0" },
        result: {
          content: [
            { type: "text", text: "[]" },
            { type: "text", text: "WARNING: Failed to update clip 285" },
          ],
        },
        error: null,
        status: "completed",
      },
    });

    expect(parseCodexStream(stdout).toolCalls[0]).toStrictEqual({
      name: "ppal-update-clip",
      args: { path: "t0/s0" },
      result: "[]",
      warnings: ["WARNING: Failed to update clip 285"],
      isError: false,
    });
  });

  it("throws on fatal turn errors and ignores stray output", () => {
    const stdout = [
      "warning line",
      JSON.stringify({ type: "turn.failed", error: { message: "boom" } }),
    ].join("\n");

    expect(() => parseCodexStream(stdout)).toThrow(/boom/);
  });
});

describe("countCodexSteps", () => {
  /**
   * Count the steps in a completed item of the given type.
   * @param type - The item's `type` field
   * @returns Steps the event spends
   */
  function stepsForCompleted(type: string): number {
    return countCodexSteps({ type: "item.completed", item: { type } });
  }

  it("counts a finished MCP call", () => {
    expect(stepsForCompleted("mcp_tool_call")).toBe(1);
  });

  it("ignores reasoning, replies, unfinished calls, and non-item events", () => {
    expect(stepsForCompleted("reasoning")).toBe(0);
    // Narration alongside a tool call would otherwise cost the turn two steps,
    // halving the tool work the shared budget buys.
    expect(stepsForCompleted("agent_message")).toBe(0);
    expect(
      countCodexSteps({
        type: "item.started",
        item: { type: "mcp_tool_call" },
      }),
    ).toBe(0);
    expect(countCodexSteps({ type: "turn.completed" })).toBe(0);
    expect(countCodexSteps({ type: "item.completed" })).toBe(0);
  });
});
