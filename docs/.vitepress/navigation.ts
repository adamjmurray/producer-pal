// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { type DefaultTheme } from "vitepress";

// English labels and links. Other languages get theirs from localizeNavigation,
// which looks each label up in the language's strings file.

export const NAV: DefaultTheme.NavItemWithLink[] = [
  { text: "Installation", link: "/installation" },
  { text: "Guide", link: "/guide" },
  { text: "Features", link: "/features" },
  { text: "Roadmap", link: "/roadmap" },
  { text: "Vision", link: "/vision" },
  { text: "Support", link: "/support" },
  {
    text: "GitHub",
    link: "https://github.com/adamjmurray/producer-pal",
  },
];

export const SIDEBAR: DefaultTheme.SidebarItem[] = [
  {
    text: "Installation",
    link: "/installation",
    items: [
      {
        text: "Use Your AI Subscription",
        items: [
          {
            text: "Desktop Apps",
            link: "/installation/desktop-apps",
            items: [
              {
                text: "Claude Desktop",
                link: "/installation/claude-desktop",
              },
              { text: "ChatGPT App", link: "/installation/chatgpt-app" },
              {
                text: "Google Antigravity",
                link: "/installation/antigravity",
              },
              { text: "Mistral Vibe", link: "/installation/mistral-vibe" },
            ],
          },
          {
            text: "CLI Coding Agents",
            link: "/installation/cli",
            items: [
              { text: "Claude Code", link: "/installation/claude-code" },
              { text: "Codex CLI", link: "/installation/codex-cli" },
              {
                text: "Antigravity CLI",
                link: "/installation/antigravity-cli",
              },
              {
                text: "Mistral Vibe CLI",
                link: "/installation/mistral-vibe-cli",
              },
            ],
          },
        ],
      },
      {
        text: "Use API Keys",
        items: [
          { text: "AI Routers", link: "/installation/ai-routers" },
          { text: "Provider API Keys", link: "/installation/api-keys" },
        ],
      },
      {
        text: "Use a Local Model",
        link: "/installation/choose-local",
        items: [
          { text: "Built-in Chat UI", link: "/installation/local-ai" },
          { text: "Unsloth", link: "/installation/unsloth" },
          { text: "Bionic / LM Studio", link: "/installation/bionic" },
        ],
      },
      {
        text: "Other Options",
        link: "/installation/advanced",
        items: [
          { text: "Other MCP Clients", link: "/installation/other-mcp" },
          {
            text: "Remote Access",
            link: "/installation/remote-access",
            items: [
              { text: "Claude Web", link: "/installation/claude-web" },
              { text: "ChatGPT Web", link: "/installation/chatgpt-web" },
              {
                text: "Mistral Vibe Web",
                link: "/installation/mistral-vibe-web",
              },
            ],
          },
          {
            text: "Choose by Provider",
            link: "/installation/choose-by-provider",
            collapsed: true,
            items: [
              {
                text: "Claude / Anthropic",
                link: "/installation/choose-claude",
              },
              {
                text: "ChatGPT / OpenAI",
                link: "/installation/choose-openai",
              },
              {
                text: "Gemini / Google",
                link: "/installation/choose-gemini",
              },
              {
                text: "Mistral / Mistral AI",
                link: "/installation/choose-mistral",
              },
              {
                text: "Multi / AI Routers",
                link: "/installation/choose-multi",
              },
            ],
          },
        ],
      },
      { text: "Upgrading", link: "/installation/upgrading" },
    ],
  },
  {
    text: "Guide",
    link: "/guide",
    items: [
      { text: "Device Interface", link: "/guide/device" },
      { text: "Chat UI", link: "/guide/chat-ui" },
      { text: "Remote Script", link: "/guide/remote-script" },
      { text: "Clip Automation", link: "/guide/automation" },
      { text: "Full Plug-in Control", link: "/guide/plugins" },
      { text: "Context & Memory", link: "/guide/context" },
      { text: "Customizing Skills", link: "/guide/customizing-skills" },
      { text: "Optimizing Cost & Context", link: "/guide/optimizing" },
      { text: "Tool Timeouts", link: "/guide/timeouts" },
    ],
  },
  {
    // The three ways into the device. Keep them together and out of the
    // Guide list, or MCP reads as the only real path.
    text: "Integrations",
    items: [
      { text: "MCP (npx producer-pal)", link: "/guide/npx-cli" },
      { text: "REST API", link: "/guide/rest-api" },
      { text: "Agent Skills", link: "/guide/skills" },
      { text: "Extending", link: "/extending" },
      // Scripts only — a chat user reads the current schemas every session
      // and never sees the old spellings.
      { text: "Migration Guide", link: "/guide/migration" },
    ],
  },
  {
    text: "Features",
    link: "/features",
    items: [
      { text: "Tool Reference", link: "/features/tools" },
      { text: "Usage Examples", link: "/features/examples" },
      { text: "MIDI Notation", link: "/features/midi-notation" },
      { text: "Limitations", link: "/features/limitations" },
      { text: "Roadmap", link: "/roadmap" },
    ],
  },
  {
    text: "How It Works",
    link: "/how-it-works",
    items: [
      {
        text: "Running Inside Live",
        link: "/how-it-works/running-inside-live",
      },
      {
        text: "JSON Over Patch Cables",
        link: "/how-it-works/the-bridge",
      },
      {
        text: "More Than a Wrapper",
        link: "/how-it-works/more-than-a-wrapper",
      },
      {
        text: "Why Not an Extension",
        link: "/how-it-works/why-not-an-extension",
      },
    ],
  },
  {
    text: "Vision",
    link: "/vision",
  },
  {
    text: "Support",
    link: "/support",
    items: [
      { text: "Troubleshooting", link: "/support/troubleshooting" },
      { text: "Known Issues", link: "/support/known-issues" },
      { text: "Translations", link: "/support/translations" },
    ],
  },
];
