// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import {
  buildModelMessages,
  endsOnAssistantTurn,
  isMistralModelId,
  MAX_REQUEST_IMAGE_BYTES,
  MAX_REQUEST_IMAGES,
  MISTRAL_MAX_REQUEST_IMAGES,
  OMITTED_IMAGE_TEXT,
} from "#webui/chat/sdk/build-model-messages";
import { toolStepHistory } from "#webui/chat/sdk/tests/client-test-helpers";
import { type ChatMessage } from "#webui/chat/sdk/types";

describe("buildModelMessages", () => {
  it("merges consecutive user turns into a single user message", () => {
    // A compaction summary (synthetic user message) followed by the next real
    // user message: Gemini and Mistral reject two user turns in a row.
    const result = buildModelMessages([
      {
        role: "user",
        content: "summary of earlier turns",
        isCompactionSummary: true,
      },
      { role: "user", content: "now add a bass line" },
    ]);

    expect(result).toStrictEqual([
      {
        role: "user",
        content: "summary of earlier turns\n\nnow add a bass line",
      },
    ]);
  });

  it("keeps alternating turns separate", () => {
    const result = buildModelMessages([
      { role: "user", content: "u1" },
      { role: "assistant", content: "a1" },
      { role: "user", content: "u2" },
    ]);

    expect(result).toStrictEqual([
      { role: "user", content: "u1" },
      { role: "assistant", content: "a1" },
      { role: "user", content: "u2" },
    ]);
  });

  it("does not merge a user turn across a tool-result message", () => {
    // An assistant turn with tool calls emits an assistant message plus a tool
    // message, so a following user turn must not fold into the earlier user.
    const result = buildModelMessages([
      { role: "user", content: "u1" },
      {
        role: "assistant",
        content: "",
        toolCalls: [{ id: "1", name: "read-song", args: {} }],
        toolResults: [{ id: "1", name: "read-song", args: {}, result: "ok" }],
      },
      { role: "user", content: "u2" },
    ]);

    expect(result.map((m) => m.role)).toStrictEqual([
      "user",
      "assistant",
      "tool",
      "user",
    ]);
    expect(result.at(-1)).toStrictEqual({ role: "user", content: "u2" });
  });

  it("sends a non-string tool result as JSON, as the SDK does within a turn", () => {
    // Gemini sends JSON and text results differently, so replaying a structured
    // result as a string would break its cache on the next turn.
    const result = buildModelMessages([
      {
        role: "assistant",
        content: "",
        toolCalls: [{ id: "1", name: "read-song", args: {} }],
        toolResults: [
          { id: "1", name: "read-song", args: {}, result: { bpm: 120 } },
        ],
      },
    ]);

    const toolMessage = result.find((m) => m.role === "tool");

    expect(toolMessage?.content).toStrictEqual([
      {
        type: "tool-result",
        toolCallId: "1",
        toolName: "read-song",
        output: { type: "json", value: { bpm: 120 } },
      },
    ]);
  });

  it.each([
    [
      "the error text the SDK sent within the turn",
      "boom",
      "Error: boom",
      "Error: boom",
    ],
    [
      "the plain message for a result recorded without it",
      "boom",
      undefined,
      "boom",
    ],
    [
      "a structured result as JSON for a result recorded without it",
      { code: 1 },
      undefined,
      '{"code":1}',
    ],
  ])(
    "sends a failed tool call as error-text with %s",
    (_name, result, errorText, value) => {
      const failed = { id: "1", name: "t", args: {}, result };
      const [, tool] = buildModelMessages([
        {
          role: "assistant",
          content: "",
          toolCalls: [{ id: "1", name: "t", args: {} }],
          toolResults: [{ ...failed, isError: true, errorText }],
        },
      ]);
      const parts = tool?.content as Array<{ output: unknown }>;

      expect(parts[0]?.output).toStrictEqual({ type: "error-text", value });
    },
  );

  it("never sends a message's creation time to the model", () => {
    const result = buildModelMessages([
      { role: "user", content: "Hi", createdAt: 1234567 },
      {
        role: "assistant",
        content: "Hello",
        toolCalls: [{ id: "1", name: "t", args: {} }],
        toolResults: [{ id: "1", name: "t", args: {}, result: "ok" }],
        createdAt: 1234568,
      },
    ]);

    expect(JSON.stringify(result)).not.toContain("1234567");
    expect(JSON.stringify(result)).not.toContain("createdAt");
  });

  it("never sends a subagent transcript to the model, only the compact result", () => {
    // The worker transcript rides on the tool-result for the UI, but the model
    // must see only the compact result — else the orchestrator context blows up.
    const result = buildModelMessages([
      {
        role: "assistant",
        content: "",
        toolCalls: [{ id: "1", name: "spawn_subagent", args: { task: "x" } }],
        toolResults: [
          {
            id: "1",
            name: "spawn_subagent",
            args: { task: "x" },
            result: "Added a bassline.",
            subagentTranscript: [
              { role: "user", content: "x" },
              { role: "assistant", content: "lots of internal reasoning" },
            ],
          },
        ],
      },
    ]);

    const toolMessage = result.find((m) => m.role === "tool");

    expect(toolMessage?.content).toStrictEqual([
      {
        type: "tool-result",
        toolCallId: "1",
        toolName: "spawn_subagent",
        output: { type: "text", value: "Added a bassline." },
      },
    ]);
    // No transcript text leaked into the model payload anywhere.
    expect(JSON.stringify(result)).not.toContain("internal reasoning");
  });

  it("starts the model payload at the compaction summary, dropping prior turns", () => {
    // Compaction keeps the prior turns in history for display, but the model
    // should only see the summary and everything after it.
    const result = buildModelMessages([
      { role: "user", content: "u1" },
      { role: "assistant", content: "a1" },
      { role: "user", content: "u2" },
      { role: "assistant", content: "a2" },
      { role: "user", content: "summary", isCompactionSummary: true },
      { role: "user", content: "continue from here" },
    ]);

    expect(result).toStrictEqual([
      { role: "user", content: "summary\n\ncontinue from here" },
    ]);
  });

  it("uses the most recent summary when the history is compacted twice", () => {
    const result = buildModelMessages([
      { role: "user", content: "u1" },
      { role: "user", content: "first summary", isCompactionSummary: true },
      { role: "assistant", content: "a1" },
      { role: "user", content: "second summary", isCompactionSummary: true },
      { role: "assistant", content: "a2" },
    ]);

    expect(result).toStrictEqual([
      { role: "user", content: "second summary" },
      { role: "assistant", content: "a2" },
    ]);
  });

  it("returns the full history when there is no compaction summary", () => {
    const result = buildModelMessages([
      { role: "user", content: "u1" },
      { role: "assistant", content: "a1" },
    ]);

    expect(result).toStrictEqual([
      { role: "user", content: "u1" },
      { role: "assistant", content: "a1" },
    ]);
  });

  describe("reasoning re-emission", () => {
    const withReasoning = {
      role: "assistant" as const,
      content: "answer",
      reasoningParts: [{ text: "thinking", signature: "sig-1" }],
    };

    it("re-emits a signed reasoning block before the text when enabled", () => {
      const result = buildModelMessages([withReasoning], true);

      expect(result[0]!.content).toStrictEqual([
        {
          type: "reasoning",
          text: "thinking",
          providerOptions: { anthropic: { signature: "sig-1" } },
        },
        { type: "text", text: "answer" },
      ]);
    });

    it("re-emits reasoning before tool calls", () => {
      const result = buildModelMessages(
        [
          {
            role: "assistant",
            content: "",
            toolCalls: [{ id: "t1", name: "read-song", args: {} }],
            toolResults: [
              { id: "t1", name: "read-song", args: {}, result: "ok" },
            ],
            reasoningParts: [{ text: "plan", signature: "sig-2" }],
          },
        ],
        true,
      );

      expect(result[0]!.content).toStrictEqual([
        {
          type: "reasoning",
          text: "plan",
          providerOptions: { anthropic: { signature: "sig-2" } },
        },
        {
          type: "tool-call",
          toolCallId: "t1",
          toolName: "read-song",
          input: {},
        },
      ]);
    });

    it("re-emits redacted reasoning as an empty block", () => {
      const result = buildModelMessages(
        [
          {
            role: "assistant",
            content: "answer",
            reasoningParts: [{ text: "", redactedData: "redacted-blob" }],
          },
        ],
        true,
      );

      expect(result[0]!.content).toStrictEqual([
        {
          type: "reasoning",
          text: "",
          providerOptions: { anthropic: { redactedData: "redacted-blob" } },
        },
        { type: "text", text: "answer" },
      ]);
    });

    it("replays OpenRouter details with empty text when the step kept no reasoning text", () => {
      const details = [{ type: "reasoning.encrypted", data: "enc" }];
      const result = buildModelMessages(
        [
          {
            role: "assistant",
            content: "answer",
            openrouterReasoningDetails: details,
            responseModel: "anthropic/claude-sonnet-5.5",
          },
        ],
        { openrouter: "anthropic/claude-sonnet-5.5" },
      );

      expect(result[0]!.content).toStrictEqual([
        {
          type: "reasoning",
          text: "",
          providerOptions: { openrouter: { reasoning_details: details } },
        },
        { type: "text", text: "answer" },
      ]);
    });

    it("keeps plain string content when reasoning is not requested", () => {
      const result = buildModelMessages([withReasoning], false);

      expect(result[0]!.content).toBe("answer");
    });

    it("keeps plain string content when a block has no signature", () => {
      const result = buildModelMessages(
        [
          {
            role: "assistant",
            content: "answer",
            reasoningParts: [{ text: "t" }],
          },
        ],
        true,
      );

      expect(result[0]!.content).toBe("answer");
    });

    it("drops a redacted-only turn from the model view when reasoning is not re-emitted", () => {
      // A turn whose only content is a redacted thinking block has empty text
      // and no tool calls. With thinking off the reasoning isn't re-emitted, so
      // sending it would be an empty assistant message (providers reject it).
      // It must be omitted from the payload while staying in the UI history.
      const result = buildModelMessages(
        [
          { role: "user", content: "hi" },
          {
            role: "assistant",
            content: "",
            reasoningParts: [{ text: "", redactedData: "redacted-blob" }],
          },
          { role: "user", content: "still there?" },
        ],
        false,
      );

      expect(result).toStrictEqual([
        { role: "user", content: "hi\n\nstill there?" },
      ]);
    });

    it("falls back to plain content when reasoning mixes signed and unsigned blocks", () => {
      // Emitting only the signed subset would be a partial thinking sequence
      // whose signature no longer matches its truncated content (Anthropic
      // rejects it), so the whole turn degrades to plain (non-thinking) content.
      const result = buildModelMessages(
        [
          {
            role: "assistant",
            content: "answer",
            reasoningParts: [
              { text: "signed", signature: "sig-1" },
              { text: "unsigned" },
            ],
          },
        ],
        true,
      );

      expect(result[0]!.content).toBe("answer");
    });
  });
});

describe("endsOnAssistantTurn", () => {
  it("is false when the last turn is the user's", () => {
    // A 429 before the model produced anything: the request is already complete
    // and valid, so a retry needs nothing added.
    expect(
      endsOnAssistantTurn([{ role: "user", content: "add a bassline" }]),
    ).toBe(false);
  });

  it("is false after a tool step, because the wire ends on tool results", () => {
    // The common shape for a Producer Pal 429: several tool steps completed and
    // a later step's request was rate-limited. History ends on an assistant
    // turn, but it emits assistant + tool, and ending on tool results is exactly
    // what continuing a tool loop looks like.
    const history = toolStepHistory("add a bassline");

    expect(buildModelMessages(history).at(-1)?.role).toBe("tool");
    expect(endsOnAssistantTurn(history)).toBe(false);
  });

  it("is true for a text turn with no tool calls", () => {
    // The model streamed text and then the error surfaced. This is the one shape
    // that is not a valid request to resume from.
    expect(
      endsOnAssistantTurn([
        { role: "user", content: "add a bassline" },
        { role: "assistant", content: "Working on it…" },
      ]),
    ).toBe(true);
  });

  it("is false once a resume turn is already in place", () => {
    // The second retry of the same turn: a "continue" is already the last turn,
    // so appending another would send "continue\n\ncontinue" to the model.
    expect(
      endsOnAssistantTurn([
        { role: "user", content: "add a bassline" },
        { role: "assistant", content: "Working on it…" },
        { role: "user", content: "continue" },
      ]),
    ).toBe(false);
  });

  it("follows includeReasoning for a reasoning-only turn", () => {
    // With thinking off the turn has no model-visible content and is dropped
    // from the payload entirely, leaving the user turn last. With thinking on the
    // signed block IS the content, so the conversation really does end on
    // assistant.
    const history: ChatMessage[] = [
      { role: "user", content: "add a bassline" },
      {
        role: "assistant",
        content: "",
        reasoningParts: [{ text: "planning", signature: "sig" }],
      },
    ];

    expect(endsOnAssistantTurn(history, false)).toBe(false);
    expect(endsOnAssistantTurn(history, true)).toBe(true);
  });

  it("is false for an empty history", () => {
    expect(endsOnAssistantTurn([])).toBe(false);
  });
});

/**
 * The file part an attached image is sent as.
 * @param image - The attached image
 * @returns The expected file part
 */
const filePart = (image: { mediaType: string; data: string }) => ({
  type: "file",
  mediaType: image.mediaType,
  data: { type: "data", data: image.data },
});

describe("buildModelMessages with attached images", () => {
  const png = { mediaType: "image/png", data: "AAA" };
  const jpeg = { mediaType: "image/jpeg", data: "BBB" };

  it("sends images as image parts ahead of the text", () => {
    const result = buildModelMessages([
      { role: "user", content: "match this groove", images: [png, jpeg] },
    ]);

    expect(result).toStrictEqual([
      {
        role: "user",
        content: [
          filePart(png),
          filePart(jpeg),
          { type: "text", text: "match this groove" },
        ],
      },
    ]);
  });

  it("omits the text part when only images were sent", () => {
    const result = buildModelMessages([
      { role: "user", content: "", images: [png] },
    ]);

    expect(result).toStrictEqual([{ role: "user", content: [filePart(png)] }]);
  });

  it("merges consecutive user turns when the first carries images", () => {
    const result = buildModelMessages([
      { role: "user", content: "like this", images: [png] },
      { role: "user", content: "but slower" },
    ]);

    expect(result).toStrictEqual([
      {
        role: "user",
        content: [
          filePart(png),
          { type: "text", text: "like this\n\nbut slower" },
        ],
      },
    ]);
  });

  it("merges consecutive user turns when the second carries images", () => {
    const result = buildModelMessages([
      {
        role: "user",
        content: "summary of earlier turns",
        isCompactionSummary: true,
      },
      { role: "user", content: "like this", images: [jpeg] },
    ]);

    expect(result).toStrictEqual([
      {
        role: "user",
        content: [
          filePart(jpeg),
          { type: "text", text: "summary of earlier turns\n\nlike this" },
        ],
      },
    ]);
  });

  it("keeps every image when both merged turns carry one", () => {
    const result = buildModelMessages([
      { role: "user", content: "", images: [png] },
      { role: "user", content: "and this", images: [jpeg] },
    ]);

    expect(result).toStrictEqual([
      {
        role: "user",
        content: [
          filePart(png),
          filePart(jpeg),
          { type: "text", text: "and this" },
        ],
      },
    ]);
  });

  it("emits no text part when merged image turns have no words at all", () => {
    const result = buildModelMessages([
      { role: "user", content: "", images: [png] },
      { role: "user", content: "", images: [jpeg] },
    ]);

    expect(result).toStrictEqual([
      { role: "user", content: [filePart(png), filePart(jpeg)] },
    ]);
  });
});

describe("buildModelMessages image budget", () => {
  // Two of these fit the budget; a third doesn't.
  const bigImage = (fill: string) => ({
    mediaType: "image/png",
    data: fill.repeat(Math.floor(MAX_REQUEST_IMAGE_BYTES / 3) + 1),
  });
  const [a, b, c] = [bigImage("A"), bigImage("B"), bigImage("C")];
  const omitted = { type: "text", text: OMITTED_IMAGE_TEXT };

  it("keeps the newest images and replaces older ones with a note", () => {
    const result = buildModelMessages([
      { role: "user", content: "first", images: [a] },
      { role: "assistant", content: "ok" },
      { role: "user", content: "second", images: [b] },
      { role: "assistant", content: "ok" },
      { role: "user", content: "third", images: [c] },
    ]);

    expect(result.map((message) => message.content)).toStrictEqual([
      [omitted, { type: "text", text: "first" }],
      "ok",
      [filePart(b), { type: "text", text: "second" }],
      "ok",
      [filePart(c), { type: "text", text: "third" }],
    ]);
  });

  it("leaves out images in the newest message once it passes the budget", () => {
    const result = buildModelMessages([
      { role: "user", content: "", images: [a, b, c] },
    ]);

    expect(result).toStrictEqual([
      { role: "user", content: [filePart(a), filePart(b), omitted] },
    ]);
  });

  it("skips an image that doesn't fit and still sends smaller, older ones", () => {
    const small = { mediaType: "image/png", data: "tiny" };

    const result = buildModelMessages([
      { role: "user", content: "", images: [small] },
      { role: "assistant", content: "ok" },
      { role: "user", content: "", images: [a, b, c] },
    ]);

    expect(result.map((message) => message.content)).toStrictEqual([
      [filePart(small)],
      "ok",
      [filePart(a), filePart(b), omitted],
    ]);
  });

  it("stops at the image count limit even when the bytes fit", () => {
    const small = (data: string) => ({ mediaType: "image/png", data });
    const [x, y] = [small("x"), small("y")];
    const newer = Array.from({ length: MAX_REQUEST_IMAGES - 1 }, (_, i) =>
      small(`n${i}`),
    );

    const result = buildModelMessages([
      { role: "user", content: "", images: [x, y] },
      { role: "assistant", content: "ok" },
      { role: "user", content: "", images: newer },
    ]);

    expect(result.map((message) => message.content)).toStrictEqual([
      [filePart(x), omitted],
      "ok",
      newer.map(filePart),
    ]);
  });

  it("words the note to fit either limit, size or count", () => {
    expect(OMITTED_IMAGE_TEXT).toBe(
      "[Image left out to keep the request within its limits]",
    );
  });

  it("stops at a lower image count limit when one is given", () => {
    const images = Array.from(
      { length: MISTRAL_MAX_REQUEST_IMAGES + 1 },
      (_, i) => ({ mediaType: "image/png", data: `m${i}` }),
    );

    const result = buildModelMessages(
      [{ role: "user", content: "", images }],
      false,
      MISTRAL_MAX_REQUEST_IMAGES,
    );

    expect(result[0]?.content).toStrictEqual([
      ...images.slice(0, -1).map(filePart),
      omitted,
    ]);
  });
});

describe("isMistralModelId", () => {
  it.each(["mistralai/mistral-large", "mistral/pixtral-12b", "Mistralai/X"])(
    "matches %s",
    (id) => {
      expect(isMistralModelId(id)).toBe(true);
    },
  );

  it.each(["gpt-4o", "anthropic/claude-sonnet-4.5", "openai/mistral-tuned"])(
    "does not match %s",
    (id) => {
      expect(isMistralModelId(id)).toBe(false);
    },
  );
});
