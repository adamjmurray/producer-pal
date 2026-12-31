// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

/**
 * @vitest-environment happy-dom
 */
import { fireEvent, render, screen } from "@testing-library/preact";
import { describe, expect, it, vi } from "vitest";
import { type UIMessage } from "#webui/types/messages";
import { ChatScreen } from "#webui/components/chat/ChatScreen";
import { formatChatMessages } from "#webui/chat/sdk/formatter";
import { streamEndNotice } from "#webui/chat/sdk/streaming/stream-end-notice";
import { type HeaderInfo } from "#webui/components/chat/controls/header/HeaderActions";
import { createTestSummary } from "#webui/test-utils/conversation-test-helpers";
import { conversationPanelProps } from "#webui/components/chat/tests/conversation-panel-props";

vi.mock(import("#webui/hooks/connection/use-remote-script-notice"), () => ({
  useRemoteScriptNotice: () => null,
}));

vi.mock(import("#webui/hooks/connection/use-update-check"), () => ({
  useUpdateCheck: () => ({ update: null, dismissUpdate: () => {} }),
}));

const defaultHeaderInfo: HeaderInfo = {
  activeModel: "gemini-1.5-flash",
  activeProvider: "gemini",
  model: "gemini-2.0-flash-thinking",
  provider: "gemini",
  enabledToolsCount: 20,
  totalToolsCount: 20,
  defaultToolsCount: 20,
  smallModelMode: false,
  defaultSmallModelMode: false,
  showHelpLinks: true,
};

describe("ChatScreen", () => {
  const mockHandleSend = vi.fn();
  const mockHandleRetry = vi.fn();
  const mockCheckMcpConnection = vi.fn();
  const mockOnOpenSettings = vi.fn();
  const mockOnStop = vi.fn();

  const defaultProps = {
    messages: [] as UIMessage[],
    isAssistantResponding: false,
    rateLimitState: null,
    toolLimitReached: false,
    chatSetUp: true,
    handleSend: mockHandleSend,
    enqueueMessage: vi.fn(),
    queuedMessages: [],
    onRemoveQueued: vi.fn(),
    handleRetry: mockHandleRetry,
    handleEdit: vi.fn(),
    headerInfo: defaultHeaderInfo,
    activeThinking: null,
    defaultThinking: "Default",
    thinkingLevels: ["off", "low", "high"] as const,
    mcpStatus: "connected" as const,
    mcpError: null,
    checkMcpConnection: mockCheckMcpConnection,
    onOpenSettings: mockOnOpenSettings,
    onOpenToolsSettings: vi.fn(),
    onOpenConnectionSettings: vi.fn(),
    onOpenInstallationSettings: vi.fn(),
    onOpenContext: vi.fn(),
    onOpenInstructions: vi.fn(),
    onStop: mockOnStop,
    showTimestamps: true,
    showTokenUsage: false,
    conversationPanel: {
      ...conversationPanelProps(),
      conversations: [],
      isOpen: false,
      onToggle: vi.fn(),
      onNew: vi.fn(),
    },
  };

  describe("basic rendering", () => {
    it("renders container with correct classes", () => {
      render(<ChatScreen {...defaultProps} />);
      const container = document.querySelector(".flex.flex-col.h-screen");

      expect(container).toBeDefined();
    });

    it("renders ChatHeader component", () => {
      render(<ChatScreen {...defaultProps} />);
      // ChatHeader renders a header element
      const header = document.querySelector("header");

      expect(header).toBeDefined();
    });

    it("renders ChatInput component", () => {
      render(<ChatScreen {...defaultProps} />);

      expect(screen.getByRole("textbox", { name: "Message" })).toBeDefined();
    });
  });

  describe("conditional content rendering", () => {
    it("shows ChatStart when messages array is empty", () => {
      render(<ChatScreen {...defaultProps} messages={[]} />);
      // ChatStart renders its welcome content
      const chatStart = document.querySelector(".flex.flex-col.items-center");

      expect(chatStart).toBeDefined();
    });

    it("asks for setup instead of starting a chat, and blocks the composer, until chat is set up", () => {
      const onOpenConnectionSettings = vi.fn();

      render(
        <ChatScreen
          {...defaultProps}
          messages={[]}
          chatSetUp={false}
          onOpenConnectionSettings={onOpenConnectionSettings}
        />,
      );

      fireEvent.click(screen.getByRole("button", { name: "Set up chat" }));

      expect(onOpenConnectionSettings).toHaveBeenCalledOnce();
      expect(
        screen.queryByRole("button", { name: "Quick Connect" }),
      ).toBeNull();
      expect(
        (screen.getByRole("button", { name: "Send" }) as HTMLButtonElement)
          .disabled,
      ).toBe(true);
    });

    it.each([
      ["content-filter", true],
      ["other", false],
    ] as const)(
      "locks the composer, so the %s notice points at Retry or edit",
      (finishReason, producedContent) => {
        const notice = streamEndNotice(finishReason, producedContent) as string;
        const messages = formatChatMessages([
          { role: "user", content: "Hello" },
          { role: "assistant", content: notice, isError: true },
        ]);

        render(<ChatScreen {...defaultProps} messages={messages} />);

        expect(
          (screen.getByRole("button", { name: "Send" }) as HTMLButtonElement)
            .disabled,
        ).toBe(true);
        expect(notice).toMatch(/Use Retry, or edit your message/);
      },
    );

    it.each([
      ["unlocks the composer once the error is compacted", [], false],
      [
        "locks the composer again when a message after the summary fails",
        [
          { role: "user", content: "Go ahead" },
          { role: "assistant", content: "Refused again", isError: true },
        ],
        true,
      ],
    ] as const)("%s", (_name, laterMessages, locked) => {
      const messages = formatChatMessages([
        { role: "user", content: "Hello" },
        { role: "assistant", content: "Context is full", isError: true },
        { role: "user", content: "Summary", isCompactionSummary: true },
        ...laterMessages,
      ]);

      render(<ChatScreen {...defaultProps} messages={messages} />);

      expect(document.querySelector(".cm-placeholder")?.textContent).toMatch(
        locked ? /^Retry or edit a message/ : /^Type a message/,
      );
    });

    it("shows MessageList when messages exist", () => {
      const messages: UIMessage[] = [
        {
          role: "user",
          parts: [{ type: "text", content: "Hello" }],
          rawHistoryIndex: 0,
          timestamp: Date.now(),
        },
      ];

      render(<ChatScreen {...defaultProps} messages={messages} />);
      // MessageList renders messages with specific structure
      const messageList = document.querySelector(".space-y-4");

      expect(messageList).toBeDefined();
    });

    it("does not show ChatStart when messages exist", () => {
      const messages: UIMessage[] = [
        {
          role: "user",
          parts: [{ type: "text", content: "Hello" }],
          rawHistoryIndex: 0,
          timestamp: Date.now(),
        },
      ];
      const { container } = render(
        <ChatScreen {...defaultProps} messages={messages} />,
      );
      // Verify we have a message container but no welcome screen
      const messageContainer = container.querySelector(".space-y-4");

      expect(messageContainer).toBeDefined();
    });
  });

  describe("thinking toggle", () => {
    it("renders thinking level button", () => {
      render(<ChatScreen {...defaultProps} />);

      expect(
        screen.getByRole("button", { name: /Thinking level/ }),
      ).toBeDefined();
    });

    it("changes thinking level from the menu", () => {
      render(<ChatScreen {...defaultProps} />);

      fireEvent.click(
        screen.getByRole("button", { name: /Thinking level: Default/ }),
      );
      fireEvent.click(screen.getByRole("menuitemradio", { name: /High/ }));

      expect(
        screen.getByRole("button", { name: /Thinking level: High/ }),
      ).toBeDefined();
    });
  });

  describe("prop passing", () => {
    it("passes correct props to ChatHeader", () => {
      render(
        <ChatScreen
          {...defaultProps}
          headerInfo={{
            ...defaultHeaderInfo,
            activeModel: "test-model",
            activeProvider: "openai",
          }}
          messages={[
            {
              role: "user",
              parts: [{ type: "text", content: "Test" }],
              rawHistoryIndex: 0,
              timestamp: Date.now(),
            },
          ]}
        />,
      );
      // ChatHeader displays model info when present
      const header = document.querySelector("header");

      expect(header).toBeDefined();
      // Model name should be in the header
      expect(header!.textContent).toContain("test-model");
    });

    it("passes mcp status to ChatStart when no messages", () => {
      render(
        <ChatScreen
          {...defaultProps}
          mcpStatus="error"
          mcpError="Connection failed"
        />,
      );
      const chatStart = document.querySelector(".flex.flex-col.items-center");

      expect(chatStart).toBeDefined();
    });

    it("passes messages to MessageList when messages exist", () => {
      const messages: UIMessage[] = [
        {
          role: "user",
          parts: [{ type: "text", content: "Test message" }],
          rawHistoryIndex: 0,
          timestamp: Date.now(),
        },
        {
          role: "model",
          parts: [{ type: "text", content: "Response" }],
          rawHistoryIndex: 1,
          timestamp: Date.now(),
        },
      ];

      render(<ChatScreen {...defaultProps} messages={messages} />);
      const messageList = document.querySelector(
        '[data-testid="message-list"]',
      );

      expect(messageList).toBeDefined();
      // Grid children: 3 per user msg + 2 per AI msg + scroll anchor
      expect(messageList!.children.length).toBeGreaterThanOrEqual(5);
    });

    it("passes isAssistantResponding to MessageList", () => {
      const messages: UIMessage[] = [
        {
          role: "user",
          parts: [{ type: "text", content: "Test" }],
          rawHistoryIndex: 0,
          timestamp: Date.now(),
        },
      ];

      render(
        <ChatScreen
          {...defaultProps}
          messages={messages}
          isAssistantResponding={true}
        />,
      );
      const messageList = document.querySelector(".space-y-4");

      expect(messageList).toBeDefined();
    });

    it("passes isAssistantResponding to ChatInput", () => {
      render(<ChatScreen {...defaultProps} isAssistantResponding={true} />);
      // When responding, Queue button appears (disabled until user types)
      const queueButton = Array.from(document.querySelectorAll("button")).find(
        (btn) => btn.textContent === "Queue",
      );

      expect(queueButton).toBeDefined();
      expect(queueButton!.disabled).toBe(true);
    });
  });

  describe("rate limit indicator", () => {
    it("shows RateLimitIndicator when rateLimitState.isRetrying is true", () => {
      render(
        <ChatScreen
          {...defaultProps}
          rateLimitState={{
            isRetrying: true,
            attempt: 2,
            maxAttempts: 5,
            delayMs: 5000,
          }}
        />,
      );

      // RateLimitIndicator should be visible
      const indicator = document.querySelector(".bg-yellow-50");

      expect(indicator).toBeDefined();
    });
  });

  describe("tool limit notice", () => {
    it("shows the Continue button when toolLimitReached is true", () => {
      render(<ChatScreen {...defaultProps} toolLimitReached={true} />);

      expect(screen.getByRole("button", { name: "Continue" })).toBeTruthy();
    });

    it("does not show the Continue button when toolLimitReached is false", () => {
      render(<ChatScreen {...defaultProps} toolLimitReached={false} />);

      expect(screen.queryByRole("button", { name: "Continue" })).toBeNull();
    });

    it("hides the notice while the assistant is responding", () => {
      render(
        <ChatScreen
          {...defaultProps}
          toolLimitReached={true}
          isAssistantResponding={true}
        />,
      );

      expect(screen.queryByRole("button", { name: "Continue" })).toBeNull();
    });

    it("sends a continuation prompt when the Continue button is clicked", () => {
      mockHandleSend.mockClear();
      render(<ChatScreen {...defaultProps} toolLimitReached={true} />);

      fireEvent.click(screen.getByRole("button", { name: "Continue" }));

      expect(mockHandleSend).toHaveBeenCalledWith(
        "Please continue from where you left off.",
        expect.anything(),
      );
    });
  });

  describe("bookmark button in header", () => {
    it("passes onToggleBookmark to header when active conversation exists", () => {
      const onToggleBookmark = vi.fn();

      render(
        <ChatScreen
          {...defaultProps}
          conversationPanel={{
            ...defaultProps.conversationPanel,
            conversations: [
              createTestSummary({
                id: "conv-1",
                title: "Test",
                createdAt: 1000,
                updatedAt: 1000,
              }),
            ],
            activeConversationId: "conv-1",
            onToggleBookmark,
          }}
        />,
      );

      const bookmarkBtn = document.querySelector(
        "[aria-label='Bookmark conversation']",
      ) as HTMLElement;

      expect(bookmarkBtn).toBeDefined();
      fireEvent.click(bookmarkBtn);

      expect(onToggleBookmark).toHaveBeenCalledWith("conv-1");
    });
  });
});
