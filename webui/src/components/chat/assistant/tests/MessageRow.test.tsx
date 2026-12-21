// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

/**
 * @vitest-environment happy-dom
 */
import { act, fireEvent, render, screen } from "@testing-library/preact";
import { describe, expect, it, vi } from "vitest";
import { type StepTiming, type TokenUsage } from "#webui/chat/sdk/types";
import { type UIMessage } from "#webui/types/messages";

// Wraps the real editor, keeping its props so a test can fire a callback the
// image strip would never send.
const editorProps = vi.hoisted(() => ({
  current: null as {
    onRemoveImage?: (index: number) => void;
  } | null,
}));

vi.mock(
  import("#webui/components/chat/UserMessageEditor"),
  async (importOriginal) => {
    const actual = await importOriginal();

    return {
      UserMessageEditor: (props) => {
        editorProps.current = props;

        return actual.UserMessageEditor(props);
      },
    };
  },
);

import { MessageRow } from "#webui/components/chat/assistant/MessageRow";

/**
 * Render the last message of a conversation, with token usage shown.
 * @param messages - The conversation; the last one is rendered
 * @returns The render result
 */
function renderLastRow(messages: UIMessage[]) {
  const last = messages.length - 1;

  return render(
    <MessageRow
      message={messages[last]!}
      originalIdx={last}
      messages={messages}
      isAssistantResponding={false}
      showTimestamps={false}
      showTokenUsage={true}
      handleRetry={vi.fn()}
      handleEdit={vi.fn()}
      editingIndex={null}
      setEditingIndex={vi.fn()}
      editText=""
      setEditText={vi.fn()}
    />,
  );
}

/**
 * Render a single assistant MessageRow whose usage drives the TokenUsageLabel.
 * @param usage - Token usage for the assistant message
 * @param timing - Generation speed for the message's last step
 * @param earlier - Messages before it in the conversation
 * @returns The rendered container
 */
function renderAssistant(
  usage: TokenUsage,
  timing?: StepTiming,
  earlier: UIMessage[] = [],
) {
  const message: UIMessage = {
    role: "model",
    parts: [{ type: "text", content: "hi" }],
    rawHistoryIndex: 0,
    timestamp: 0,
    usage,
    timing,
  };

  return renderLastRow([...earlier, message]);
}

/**
 * Render a user MessageRow, optionally in edit mode.
 * @param parts - The user message's UI parts
 * @param editingIndex - Index being edited, or null
 * @param handleEdit - Edit callback
 * @param editText - Text in the edit box
 * @returns The rendered container
 */
function renderUser(
  parts: UIMessage["parts"],
  editingIndex: number | null,
  handleEdit = vi.fn(),
  editText = "match this",
) {
  const message: UIMessage = {
    role: "user",
    parts,
    rawHistoryIndex: 0,
    timestamp: 0,
  };

  return render(
    <MessageRow
      message={message}
      originalIdx={0}
      messages={[message]}
      isAssistantResponding={false}
      showTimestamps={false}
      showTokenUsage={false}
      handleRetry={vi.fn()}
      handleEdit={handleEdit}
      editingIndex={editingIndex}
      setEditingIndex={vi.fn()}
      editText={editText}
      setEditText={vi.fn()}
    />,
  );
}

/**
 * The data URLs of the images a render shows.
 * @param container - Rendered container
 * @returns Each image's src
 */
function imageSources(container: Element): Array<string | null> {
  return [...container.querySelectorAll("img")].map((img) =>
    img.getAttribute("src"),
  );
}

describe("MessageRow user images", () => {
  const parts: UIMessage["parts"] = [
    { type: "image", mediaType: "image/png", data: "AAA" },
    { type: "text", content: "match this" },
  ];

  it.each([
    { name: "reading", editingIndex: null },
    { name: "editing", editingIndex: 0 },
  ])("shows attached images while $name", ({ editingIndex }) => {
    const { container } = renderUser(parts, editingIndex);
    const image = container.querySelector("img");

    expect(image?.getAttribute("src")).toBe("data:image/png;base64,AAA");
  });

  it("renders the text without the image parts", () => {
    const { container } = renderUser(parts, null);

    expect(container.textContent).toContain("match this");
  });

  it("offers no remove control while reading", () => {
    renderUser(parts, null);

    expect(screen.queryByLabelText("Remove attachment 1")).toBeNull();
  });

  describe("removing images while editing", () => {
    const twoImages: UIMessage["parts"] = [
      { type: "image", mediaType: "image/png", data: "AAA" },
      { type: "image", mediaType: "image/png", data: "BBB" },
      { type: "text", content: "match this" },
    ];

    it("sends without the removed image", () => {
      const handleEdit = vi.fn();
      const { container } = renderUser(twoImages, 0, handleEdit);

      fireEvent.click(screen.getByLabelText("Remove attachment 1"));

      expect(imageSources(container)).toStrictEqual([
        "data:image/png;base64,BBB",
      ]);

      fireEvent.click(screen.getByTestId("edit-message-save"));

      expect(handleEdit).toHaveBeenCalledExactlyOnceWith(0, "match this", [0]);
    });

    it("sends without any image once all are removed", () => {
      const handleEdit = vi.fn();
      const { container } = renderUser(twoImages, 0, handleEdit);

      fireEvent.click(screen.getByLabelText("Remove attachment 1"));
      fireEvent.click(screen.getByLabelText("Remove attachment 1"));

      expect(imageSources(container)).toStrictEqual([]);

      fireEvent.click(screen.getByTestId("edit-message-save"));

      expect(handleEdit).toHaveBeenCalledExactlyOnceWith(
        0,
        "match this",
        [0, 1],
      );
    });

    it("ignores removing an image the message does not have", () => {
      const handleEdit = vi.fn();

      renderUser(twoImages, 0, handleEdit);
      void act(() => editorProps.current?.onRemoveImage?.(5));
      fireEvent.click(screen.getByTestId("edit-message-save"));

      expect(handleEdit).toHaveBeenCalledExactlyOnceWith(0, "match this", []);
    });

    it("can send an image-only message with one image fewer", () => {
      const handleEdit = vi.fn();

      renderUser(twoImages.slice(0, 2), 0, handleEdit, "");
      fireEvent.click(screen.getByLabelText("Remove attachment 2"));
      fireEvent.click(screen.getByTestId("edit-message-save"));

      expect(handleEdit).toHaveBeenCalledExactlyOnceWith(0, "", [1]);
    });
  });
});

describe("MessageRow token usage label", () => {
  it("renders cached and reasoning segments and defaults absent input/output to 0", () => {
    // inputTokens/outputTokens absent → `?? 0` nullish branches; cacheRead and
    // reasoning present (> 0) → their conditional segments render.
    const { container } = renderAssistant({
      cacheReadTokens: 9000,
      reasoningTokens: 225,
    });

    expect(container.textContent).toContain("tokens: 0");
    expect(container.textContent).toContain("9K cached");
    expect(container.textContent).toContain("225 reasoning");
    // outputTokens absent → "→ 0"
    expect(container.textContent).toContain("→ 0");
    expect(container.textContent).not.toContain("tok/s");
  });

  it("appends generation speed when the message was timed", () => {
    const { container } = renderAssistant(
      { inputTokens: 12632, outputTokens: 845 },
      { timeToFirstTokenMs: 1240, outputTokensPerSecond: 42.4 },
    );

    expect(container.textContent).toContain("· 42 tok/s · 1.2s to first token");
  });

  it("counts new tokens from the previous message's final request", () => {
    const previous: UIMessage = {
      role: "model",
      parts: [
        { type: "step-usage", usage: { inputTokens: 19300, outputTokens: 29 } },
        { type: "text", content: "connected" },
      ],
      rawHistoryIndex: 0,
      timestamp: 0,
      usage: { inputTokens: 46200, outputTokens: 200 },
    };

    const { container } = renderAssistant(
      { inputTokens: 46500, outputTokens: 157 },
      undefined,
      [previous],
    );

    expect(container.textContent).toContain("tokens: 46.5K (100 new)");
  });
});

describe("MessageRow cut-history warning", () => {
  const model = (index: number, inputTokens: number): UIMessage => ({
    role: "model",
    parts: [{ type: "text", content: "ok" }],
    rawHistoryIndex: index,
    timestamp: 0,
    usage: { inputTokens, outputTokens: 10, contextLength: 10_000 },
  });
  const user = (part: UIMessage["parts"][number]): UIMessage => ({
    role: "user",
    parts: [part],
    rawHistoryIndex: 1,
    timestamp: 0,
  });

  const renderLast = (messages: UIMessage[]): string =>
    renderLastRow(messages).container.textContent;

  it("warns when a turn starts with less input than the last one", () => {
    const text = renderLast([
      model(0, 9000),
      user({ type: "text", content: "more" }),
      model(2, 8000),
    ]);

    expect(text).toContain("dropped earlier messages");
  });

  // A tool loop that thought 800 tokens a step: the last step was sent the
  // first two steps' reasoning, which the next turn leaves out.
  const thinkingTurn = (thought = true): UIMessage => ({
    ...model(0, 6000),
    parts: [0, 1].flatMap((i) => [
      ...(thought ? [{ type: "thought" as const, content: "Hmm." }] : []),
      { type: "tool" as const, id: `t${i}`, name: "x", args: {}, result: "" },
      {
        type: "step-usage" as const,
        usage: {
          inputTokens: 2000 * (i + 1),
          outputTokens: 850,
          contextLength: 10_000,
        },
      },
    ]),
  });

  const nextTurn = (inputTokens: number, withStep: boolean): UIMessage => {
    const message = model(2, inputTokens);

    return withStep
      ? {
          ...message,
          parts: [
            { type: "tool", id: "t9", name: "x", args: {}, result: "" },
            { type: "step-usage", usage: message.usage! },
          ],
          usage: { ...message.usage!, inputTokens: inputTokens + 500 },
        }
      : message;
  };

  it.each([
    ["a reply", false],
    ["a tool step", true],
  ])(
    "doesn't warn when %s starts below a thinking turn by its reasoning",
    (_name, withStep) => {
      const text = renderLast([
        thinkingTurn(),
        user({ type: "text", content: "more" }),
        nextTurn(4610, withStep),
      ]);

      expect(text).not.toContain("dropped earlier messages");
    },
  );

  it.each([
    ["a reply", false],
    ["a tool step", true],
  ])(
    "warns when %s starts further below a thinking turn than its reasoning",
    (_name, withStep) => {
      const text = renderLast([
        thinkingTurn(),
        user({ type: "text", content: "more" }),
        nextTurn(4000, withStep),
      ]);

      expect(text).toContain("dropped earlier messages");
    },
  );

  it("warns of a small cut after a tool loop that didn't reason", () => {
    const text = renderLast([
      thinkingTurn(false),
      user({ type: "text", content: "more" }),
      model(2, 5900),
    ]);

    expect(text).toContain("dropped earlier messages");
  });

  it("compares with the last step when a turn ended without usage", () => {
    const text = renderLast([
      { ...thinkingTurn(), usage: undefined },
      user({ type: "text", content: "more" }),
      // Below the 4000 of its last step by more than the one step before it.
      model(2, 3000),
    ]);

    expect(text).toContain("dropped earlier messages");
  });

  it("doesn't warn across a compaction", () => {
    const text = renderLast([
      model(0, 9000),
      user({ type: "compaction", content: "summary" }),
      model(2, 3000),
    ]);

    expect(text).not.toContain("dropped earlier messages");
  });
});

describe("MessageRow retry target", () => {
  it("skips back over earlier assistant turns to the last user message", () => {
    const user: UIMessage = {
      role: "user",
      parts: [{ type: "text", content: "make a beat" }],
      rawHistoryIndex: 0,
      timestamp: 0,
    };
    const assistant = (index: number): UIMessage => ({
      role: "model",
      parts: [{ type: "text", content: `step ${index}` }],
      rawHistoryIndex: index,
      timestamp: 0,
    });
    const messages = [user, assistant(1), assistant(2)];
    const handleRetry = vi.fn();

    render(
      <MessageRow
        message={messages[2]!}
        originalIdx={2}
        messages={messages}
        isAssistantResponding={false}
        showTimestamps={false}
        showTokenUsage={false}
        handleRetry={handleRetry}
        handleEdit={vi.fn()}
        editingIndex={null}
        setEditingIndex={vi.fn()}
        editText=""
        setEditText={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByLabelText("Retry from your last message"));

    expect(handleRetry).toHaveBeenCalledWith(0);
  });
});

describe("MessageRow timestamp", () => {
  /**
   * Render a user row with timestamps on.
   * @param timestamp - The message's time, if it has one
   * @returns The timestamp element
   */
  function renderWithTimestamps(timestamp?: number): HTMLElement {
    const message: UIMessage = {
      role: "user",
      parts: [{ type: "text", content: "hi" }],
      rawHistoryIndex: 0,
      timestamp,
    };

    render(
      <MessageRow
        message={message}
        originalIdx={0}
        messages={[message]}
        isAssistantResponding={false}
        showTimestamps={true}
        showTokenUsage={false}
        handleRetry={vi.fn()}
        handleEdit={vi.fn()}
        editingIndex={null}
        setEditingIndex={vi.fn()}
        editText=""
        setEditText={vi.fn()}
      />,
    );

    return screen.getByTestId("message-timestamp");
  }

  it("shows the message's time", () => {
    const element = renderWithTimestamps(Date.UTC(2026, 0, 2, 12));

    expect(element.textContent).not.toBe("");
    expect(element.className).not.toContain("invisible");
  });

  it("shows nothing for a message saved without a time", () => {
    const element = renderWithTimestamps(undefined);

    expect(element.textContent).toBe("");
    expect(element.className).toContain("invisible");
  });
});
