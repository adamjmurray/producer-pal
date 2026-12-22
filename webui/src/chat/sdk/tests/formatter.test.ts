// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it, vi } from "vitest";
import {
  expectValidTimestamps,
  stripTimestamps,
} from "#webui/test-utils/message-test-helpers";
import { type ChatMessage, type StepTiming } from "#webui/chat/sdk/types";
import { formatChatMessages } from "#webui/chat/sdk/formatter";

/**
 * One assistant turn holding a completed ppal-connect call.
 * @returns The history to format
 */
function completedToolCall(): ChatMessage[] {
  return [
    {
      role: "assistant",
      content: "",
      toolCalls: [{ id: "tc1", name: "ppal-connect", args: {} }],
      toolResults: [
        { id: "tc1", name: "ppal-connect", args: {}, result: "Connected" },
      ],
    },
  ];
}

/**
 * A tool step followed by a text step, the shape that merges into one message.
 * @param timings - Per-step generation speed, when the test needs it
 * @param timings.tool - Timing for the tool step
 * @param timings.text - Timing for the text step
 * @returns The history to format
 */
function toolStepThenTextStep(timings: {
  tool?: StepTiming;
  text?: StepTiming;
}): ChatMessage[] {
  return [
    {
      role: "assistant",
      content: "",
      toolCalls: [{ id: "1", name: "ppal-connect", args: {} }],
      toolResults: [{ id: "1", name: "ppal-connect", args: {}, result: "ok" }],
      usage: TOOL_STEP_USAGE,
      ...(timings.tool && { timing: timings.tool }),
    },
    {
      role: "assistant",
      content: "Connected!",
      usage: TEXT_STEP_USAGE,
      ...(timings.text && { timing: timings.text }),
    },
  ];
}

const TOOL_STEP_USAGE = { inputTokens: 6078, outputTokens: 33 };
const TEXT_STEP_USAGE = { inputTokens: 9496, outputTokens: 195 };

describe("formatChatMessages", () => {
  it("returns empty array for empty history", () => {
    expect(formatChatMessages([])).toStrictEqual([]);
  });

  it("formats a user message", () => {
    const history: ChatMessage[] = [
      { role: "user", content: "Hello", createdAt: 1000 },
    ];
    const result = formatChatMessages(history);

    expect(result).toHaveLength(1);
    expect(stripTimestamps(result)).toStrictEqual([
      {
        role: "user",
        parts: [{ type: "text", content: "Hello" }],
        rawHistoryIndex: 0,
      },
    ]);
    expectValidTimestamps(result);
  });

  describe("timestamps", () => {
    afterEach(() => {
      vi.useRealTimers();
    });

    it("shows the stored time, however much later it is formatted", () => {
      vi.useFakeTimers();
      vi.setSystemTime(5000);
      const history: ChatMessage[] = [
        { role: "user", content: "Hi", createdAt: 1000 },
        { role: "assistant", content: "Hello", createdAt: 2000 },
      ];
      const first = formatChatMessages(history).map((m) => m.timestamp);

      vi.advanceTimersByTime(60_000);
      const second = formatChatMessages(history).map((m) => m.timestamp);

      expect(first).toStrictEqual([1000, 2000]);
      expect(second).toStrictEqual(first);
    });

    it("shows no time for a message saved without one", () => {
      const result = formatChatMessages([
        { role: "user", content: "Hi" },
        { role: "assistant", content: "Hello" },
      ]);

      expect(result.map((m) => m.timestamp)).toStrictEqual([
        undefined,
        undefined,
      ]);
    });

    it("keeps the first step's time when assistant steps merge", () => {
      const result = formatChatMessages(
        toolStepThenTextStep({}).map((m, i) => ({ ...m, createdAt: 100 + i })),
      );

      expect(result).toHaveLength(1);
      expect(result[0]?.timestamp).toBe(100);
    });
  });

  it("formats an assistant text message", () => {
    const history: ChatMessage[] = [{ role: "assistant", content: "Hi there" }];
    const result = formatChatMessages(history);

    expect(result).toHaveLength(1);
    expect(result[0]!.role).toBe("model");
    expect(result[0]!.parts).toStrictEqual([
      { type: "text", content: "Hi there" },
    ]);
  });

  it("formats reasoning as thought parts", () => {
    const history: ChatMessage[] = [
      { role: "assistant", content: "Answer", reasoning: "Thinking..." },
    ];
    const result = formatChatMessages(history);

    expect(result[0]!.parts).toStrictEqual([
      { type: "thought", content: "Thinking..." },
      { type: "text", content: "Answer" },
    ]);
  });

  it("formats tool calls with results", () => {
    const history = completedToolCall();
    const result = formatChatMessages(history);

    expect(result[0]!.parts).toStrictEqual([
      {
        type: "tool",
        // Carried through so a running call can be matched to live status.
        id: "tc1",
        name: "ppal-connect",
        args: {},
        result: '"Connected"',
        isError: undefined,
      },
    ]);
  });

  it("attaches a formatted worker transcript for a subagent tool call", () => {
    const history: ChatMessage[] = [
      {
        role: "assistant",
        content: "",
        toolCalls: [
          { id: "tc1", name: "spawn_subagent", args: { task: "bassline" } },
        ],
        toolResults: [
          {
            id: "tc1",
            name: "spawn_subagent",
            args: { task: "bassline" },
            result: "Added a bassline.",
            subagentTranscript: [
              { role: "user", content: "bassline" },
              { role: "assistant", content: "Added a bassline." },
            ],
          },
        ],
      },
    ];
    const result = formatChatMessages(history);
    const toolPart = result[0]!.parts[0]!;

    expect(toolPart.type).toBe("tool");
    // The transcript is formatted into UIMessages for the deep-dive tier.
    const messages =
      toolPart.type === "tool" ? toolPart.subagentMessages : undefined;

    expect(messages).toHaveLength(2);
    expect(messages?.[0]?.role).toBe("user");
    expect(messages?.[1]?.role).toBe("model");
  });

  it("carries the worker's index through to the tool part", () => {
    // The index is the worker's durable identity — the card labels itself with
    // it and resumeFrom addresses workers by it — so it has to survive
    // formatting independently of the transcript.
    const history: ChatMessage[] = [
      {
        role: "assistant",
        content: "",
        toolCalls: [{ id: "tc1", name: "spawn_subagent", args: { task: "x" } }],
        toolResults: [
          {
            id: "tc1",
            name: "spawn_subagent",
            args: { task: "x" },
            result: "done",
            subagentIndex: 3,
          },
        ],
      },
    ];
    const toolPart = formatChatMessages(history)[0]!.parts[0]!;

    expect(toolPart.type === "tool" ? toolPart.subagentIndex : undefined).toBe(
      3,
    );
  });

  it("omits subagentMessages and subagentIndex for an ordinary tool call", () => {
    const history = completedToolCall();
    const toolPart = formatChatMessages(history)[0]!.parts[0]!;

    expect(toolPart.type === "tool" && "subagentMessages" in toolPart).toBe(
      false,
    );
    // Absent rather than present-and-undefined: index 0 is not a valid worker
    // index, so the card can treat "has the key" as "is a worker".
    expect(toolPart.type === "tool" && "subagentIndex" in toolPart).toBe(false);
  });

  it("formats tool calls without results", () => {
    const history: ChatMessage[] = [
      {
        role: "assistant",
        content: "",
        toolCalls: [{ id: "tc1", name: "ppal-connect", args: {} }],
      },
    ];
    const result = formatChatMessages(history);

    expect(result[0]!.parts).toStrictEqual([
      {
        type: "tool",
        id: "tc1",
        name: "ppal-connect",
        args: {},
        result: null,
        isError: undefined,
      },
    ]);
  });

  it("marks error results", () => {
    const history: ChatMessage[] = [
      {
        role: "assistant",
        content: "",
        toolCalls: [{ id: "tc1", name: "ppal-read", args: {} }],
        toolResults: [
          {
            id: "tc1",
            name: "ppal-read",
            args: {},
            result: "Something failed",
            isError: true,
          },
        ],
      },
    ];
    const result = formatChatMessages(history);
    const toolPart = result[0]!.parts[0]!;

    expect(toolPart.type).toBe("tool");
    expect(toolPart).toHaveProperty("isError", true);
  });

  it("merges consecutive assistant messages into one UI message", () => {
    const history: ChatMessage[] = [
      { role: "assistant", content: "First" },
      { role: "assistant", content: " second" },
    ];
    const result = formatChatMessages(history);

    // Two assistant messages merge into a single UI message with combined text
    expect(result).toHaveLength(1);
    expect(result[0]!.parts).toStrictEqual([
      { type: "text", content: "First second" },
    ]);
  });

  it("does not merge messages with different roles", () => {
    const history: ChatMessage[] = [
      { role: "user", content: "Hello" },
      { role: "assistant", content: "Hi" },
      { role: "user", content: "Bye" },
    ];
    const result = formatChatMessages(history);

    expect(result).toHaveLength(3);
  });

  it("tracks rawHistoryIndex correctly", () => {
    const history: ChatMessage[] = [
      { role: "user", content: "Q1" },
      { role: "assistant", content: "A1" },
      { role: "user", content: "Q2" },
    ];
    const result = formatChatMessages(history);

    expect(result[0]!.rawHistoryIndex).toBe(0);
    expect(result[1]!.rawHistoryIndex).toBe(1);
    expect(result[2]!.rawHistoryIndex).toBe(2);
  });

  it("marks the last thought as open", () => {
    const history: ChatMessage[] = [
      { role: "assistant", content: "", reasoning: "Thinking..." },
    ];
    const result = formatChatMessages(history);
    const thoughtPart = result[0]!.parts[0]!;

    expect(thoughtPart.type).toBe("thought");
    expect(thoughtPart).toHaveProperty("isOpen", true);
  });

  it("handles assistant with reasoning, text, and tools", () => {
    const history: ChatMessage[] = [
      {
        role: "assistant",
        content: "Here's the result",
        reasoning: "Let me think",
        toolCalls: [{ id: "tc1", name: "ppal-read", args: { id: "1" } }],
        toolResults: [
          { id: "tc1", name: "ppal-read", args: { id: "1" }, result: "data" },
        ],
      },
    ];
    const result = formatChatMessages(history);

    expect(result[0]!.parts).toHaveLength(3);
    expect(result[0]!.parts[0]!.type).toBe("thought");
    expect(result[0]!.parts[1]!.type).toBe("text");
    expect(result[0]!.parts[2]!.type).toBe("tool");
  });

  it("skips empty content for assistant messages", () => {
    const history: ChatMessage[] = [{ role: "assistant", content: "" }];
    const result = formatChatMessages(history);

    expect(result[0]!.parts).toStrictEqual([]);
  });

  it("preserves responseModel on assistant messages", () => {
    const history: ChatMessage[] = [
      {
        role: "assistant",
        content: "Hello",
        responseModel: "gpt-4o-2024-08-06",
      },
    ];
    const result = formatChatMessages(history);

    expect(result[0]!.responseModel).toBe("gpt-4o-2024-08-06");
  });

  it("appends reasoning to existing thought part in merged messages", () => {
    const history: ChatMessage[] = [
      { role: "assistant", content: "", reasoning: "Part 1" },
      { role: "assistant", content: "Answer", reasoning: " Part 2" },
    ];
    const result = formatChatMessages(history);

    // Merged into one message; reasoning parts merge into one thought
    expect(result).toHaveLength(1);
    expect(result[0]!.parts[0]!.type).toBe("thought");
    expect(result[0]!.parts[0]).toHaveProperty("content", "Part 1 Part 2");
  });

  it("inserts step-usage part when merging tool step into text step", () => {
    const result = formatChatMessages(toolStepThenTextStep({}));

    expect(result).toHaveLength(1);

    const stepUsagePart = result[0]!.parts.find((p) => p.type === "step-usage");

    expect(stepUsagePart).toBeDefined();
    expect(stepUsagePart).toHaveProperty("usage", TOOL_STEP_USAGE);
    expect(stepUsagePart).not.toHaveProperty("timing");
    expect(result[0]!.usage).toStrictEqual(TEXT_STEP_USAGE);
    expect(result[0]!.timing).toBeUndefined();
  });

  it("carries each step's timing onto its own usage", () => {
    const tool = { timeToFirstTokenMs: 840, outputTokensPerSecond: 38 };
    const text = { timeToFirstTokenMs: 1240, outputTokensPerSecond: 42 };
    const result = formatChatMessages(toolStepThenTextStep({ tool, text }));
    const stepUsagePart = result[0]!.parts.find((p) => p.type === "step-usage");

    expect(stepUsagePart).toHaveProperty("timing", tool);
    expect(result[0]!.timing).toStrictEqual(text);
  });

  it("drops a merged-away step's timing when the next step has none", () => {
    // Merging without a tool part keeps no step-usage part, so the untimed
    // step's usage must not inherit the timed step's speed.
    const history: ChatMessage[] = [
      {
        role: "assistant",
        content: "Thinking",
        usage: TOOL_STEP_USAGE,
        timing: { timeToFirstTokenMs: 840, outputTokensPerSecond: 38 },
      },
      { role: "assistant", content: "Connected!", usage: TEXT_STEP_USAGE },
    ];
    const result = formatChatMessages(history);

    expect(result[0]!.usage).toStrictEqual(TEXT_STEP_USAGE);
    expect(result[0]!.timing).toBeUndefined();
  });

  it("formats error messages as error parts", () => {
    const history: ChatMessage[] = [
      { role: "user", content: "Hello" },
      { role: "assistant", content: "Error: Network failed", isError: true },
    ];
    const result = formatChatMessages(history);

    expect(result).toHaveLength(2);
    expect(result[1]!.role).toBe("model");
    expect(result[1]!.parts).toStrictEqual([
      { type: "error", content: "Error: Network failed", isError: true },
    ]);
  });

  it("does not merge error messages with preceding assistant messages", () => {
    const history: ChatMessage[] = [
      { role: "assistant", content: "Partial response" },
      { role: "assistant", content: "Error: Connection lost", isError: true },
    ];
    const result = formatChatMessages(history);

    expect(result).toHaveLength(2);
    expect(result[0]!.parts[0]!.type).toBe("text");
    expect(result[1]!.parts[0]!.type).toBe("error");
  });

  it("tracks rawHistoryIndex correctly for error messages", () => {
    const history: ChatMessage[] = [
      { role: "user", content: "Q1" },
      { role: "assistant", content: "Error: fail", isError: true },
    ];
    const result = formatChatMessages(history);

    expect(result[1]!.rawHistoryIndex).toBe(1);
  });

  it("does not insert step-usage for text-only merged messages", () => {
    const history: ChatMessage[] = [
      { role: "assistant", content: "Part 1", usage: { inputTokens: 100 } },
      { role: "assistant", content: "Part 2", usage: { inputTokens: 200 } },
    ];
    const result = formatChatMessages(history);

    expect(result).toHaveLength(1);
    expect(result[0]!.parts.every((p) => p.type !== "step-usage")).toBe(true);
  });

  it("skips holes in the history rather than formatting them", () => {
    const history = [
      { role: "user", content: "Hello" },
      undefined,
    ] as unknown as ChatMessage[];

    expect(formatChatMessages(history)).toHaveLength(1);
  });

  it("formats a compaction summary as a compaction part", () => {
    const history: ChatMessage[] = [
      { role: "user", content: "Earlier summary", isCompactionSummary: true },
    ];
    const result = formatChatMessages(history);

    expect(result[0]!.parts).toStrictEqual([
      { type: "compaction", content: "Earlier summary" },
    ]);
  });

  it("puts a user message's images ahead of its text", () => {
    const history: ChatMessage[] = [
      {
        role: "user",
        content: "like this",
        images: [
          { mediaType: "image/png", data: "AAA" },
          { mediaType: "image/webp", data: "BBB" },
        ],
      },
    ];
    const result = formatChatMessages(history);

    expect(result[0]!.parts).toStrictEqual([
      { type: "image", mediaType: "image/png", data: "AAA" },
      { type: "image", mediaType: "image/webp", data: "BBB" },
      { type: "text", content: "like this" },
    ]);
  });

  it("formats an image-only message with no text part", () => {
    const history: ChatMessage[] = [
      {
        role: "user",
        content: "",
        images: [{ mediaType: "image/png", data: "AAA" }],
      },
    ];

    expect(formatChatMessages(history)[0]!.parts).toStrictEqual([
      { type: "image", mediaType: "image/png", data: "AAA" },
    ]);
  });
});
