// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { type Page, type Route, expect } from "@playwright/test";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

// Reuse the console-capture helpers from the live suite so the two suites stay
// in lockstep (and to avoid a duplicate copy tripping the e2e duplication gate).
export {
  expectNoConsoleOutput,
  setupConsoleCapture,
} from "../webui/webui-test-helpers";

/**
 * Filesystem path to the built single-file UI bundle. The same bundle serves
 * both `/chat` and `/context` (main.tsx branches on the pathname), so the
 * context suite fulfills its document route from this too (see
 * ./context-test-helpers.ts).
 */
export const BUILT_UI_PATH = fileURLToPath(
  new URL("../../max-for-live-device/chat-ui.html", import.meta.url),
);

/**
 * The same UI built with ENABLE_GEN_UI (`npm run ui:build:gen`). The release
 * UI has no generative-UI panel, so the gen specs serve this one.
 */
export const BUILT_GEN_UI_PATH = fileURLToPath(
  new URL("../../test-reports/gen-ui/chat-ui.html", import.meta.url),
);

/**
 * Serve the gen-UI build instead of the release UI. Call after `installStubs`
 * (the later route wins).
 * @param page - Playwright page
 */
export async function serveGenUi(page: Page): Promise<void> {
  if (!existsSync(BUILT_GEN_UI_PATH)) {
    throw new Error(
      `${BUILT_GEN_UI_PATH} is missing: run \`npm run ui:build:gen\` first.`,
    );
  }

  await page.route("**/chat-ui.html*", (route) =>
    route.fulfill({
      path: BUILT_GEN_UI_PATH,
      contentType: "text/html; charset=utf-8",
    }),
  );
}

/** A conversation record shaped like the IndexedDB store expects. Mirrors the
 * fields read by listConversations(); newer fields missing here are filled by
 * the app's normalizeLegacyRecord() on read. */
export interface SeedConversation {
  id: string;
  title: string | null;
  createdAt: number;
  updatedAt: number;
  bookmarked: boolean;
  provider: string | null;
  model: string | null;
  modelLabel: string | null;
  sessionType: "text" | "voice";
  messages: Array<{ role: "user" | "assistant"; content: string }>;
  /** Branch linkage (edit/retry forks); mirrors ConversationRecord. Omitted on
   * non-forked records. */
  forkParentId?: string;
  forkedAtIndex?: number;
  /** The system prompt the conversation locked; omitted on legacy records. */
  systemInstruction?: string;
  /** Set on records that came from a file import. */
  imported?: boolean;
}

/**
 * Build a conversation seed record with sensible defaults (Gemini text chat,
 * unbookmarked, no messages). Override any field via `overrides`.
 * @param overrides - Fields to override on the default record
 * @returns A full seed record ready for {@link seedConversations}
 */
export function makeConversation(
  overrides: Partial<SeedConversation> & Pick<SeedConversation, "id">,
): SeedConversation {
  return {
    title: null,
    createdAt: 1,
    updatedAt: 1,
    bookmarked: false,
    provider: "gemini",
    model: "gemini-4-carbon",
    modelLabel: "Gemini 4 Carbon",
    sessionType: "text",
    messages: [],
    ...overrides,
  };
}

/**
 * Full setup for a stubbed UI test: install network stubs + a configured-
 * settings localStorage bypass, load the built chat UI, seed IndexedDB with the
 * given conversations, reload so the app reads them, and open the history panel.
 * @param page - Playwright page
 * @param conversations - Conversation records to seed
 */
export async function setupUiTest(
  page: Page,
  conversations: SeedConversation[],
): Promise<void> {
  await installStubs(page);
  await page.goto("/chat-ui.html");
  await seedConversations(page, conversations);
  await page.reload();
  await openHistoryPanel(page);
}

/**
 * The Installation tab's status reads, and the header badge's: nothing
 * installed, nothing to offer, and "Remote Control" off. A spec
 * that wants more registers its own route after this.
 * @param page - Playwright page
 */
async function stubInstallationStatus(page: Page): Promise<void> {
  // Remote script status (the header badge reads it on load) — not installed,
  // so no badge. A spec that wants one registers its own route after this.
  await page.route("**/remote-script", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        userLibrary: null,
        installed: false,
        installedVersion: null,
        bundledVersion: "1.2.0",
        running: false,
        runningVersion: null,
        liveVersion: null,
        otherOnPort: null,
        updateAvailable: false,
        installedNewer: false,
      }),
    }),
  );

  // Device install status (the Installation tab reads it) — a device that
  // hasn't said where it is, so there is nothing to offer. A spec that wants
  // more registers its own route after this.
  await page.route("**/device-install", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        source: null,
        problem: "unknown-source",
        userLibrary: null,
        path: null,
        state: null,
        version: "1.2.0",
        installedVersion: null,
        otherCopies: [],
      }),
    }),
  );

  await page.route("**/network-access", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ allowNetwork: false }),
    }),
  );
}

/**
 * Install all route stubs and the settings-gate bypass. Must run before the
 * first navigation (addInitScript applies to every subsequent document).
 * @param page - Playwright page
 * @param options - Stub options
 * @param options.chatSetUp - Seed a set-up chat (default). False leaves the
 * browser as a first visit: no stored settings, chat not set up.
 */
export async function installStubs(
  page: Page,
  { chatSetUp = true }: { chatSetUp?: boolean } = {},
): Promise<void> {
  // Serve the built single-file UI without a static server. The trailing `*`
  // also matches a deep link's query string (`?settings=installation`).
  await page.route("**/chat-ui.html*", (route) =>
    route.fulfill({
      path: BUILT_UI_PATH,
      contentType: "text/html; charset=utf-8",
    }),
  );

  // Stub the MCP endpoint so the on-mount connect/listTools succeeds and the
  // status reads "connected" (no connection-refused console noise).
  await page.route("**/mcp", fulfillMcp);

  // Server config poll — return a benign, all-off config.
  await page.route("**/config", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        smallModelMode: false,
        liveApiEnabled: false,
        liveApiForcedOn: false,
      }),
    }),
  );

  // Custom system prompt read (the chat mounts useSystemPrompt) — empty
  // means "use the built-in instruction", the default state under test.
  await page.route("**/system-prompt", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ content: "" }),
    }),
  );

  // The rest of the context editor's endpoints. Nothing on the chat screen
  // fetches these; they only fire once the context overlay mounts ContextTabs,
  // which mounts every tab's hook at once. Empty payloads are enough — the
  // editor's own behavior is covered by the /context suite.
  await page.route("**/global-context", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ content: "" }),
    }),
  );
  await page.route("**/skill-overrides", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ slots: [] }),
    }),
  );
  await page.route("**/memory", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ entries: [] }),
    }),
  );

  // Update check (useUpdateCheck) — the server's cached answer, not GitHub. A
  // literal `null` body means "up to date", so no update link renders.
  await page.route("**/update", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: "null",
    }),
  );

  // OpenRouter's public model list, which an OpenRouter chat with thinking Off
  // reads. An empty list keeps the suite off the network.
  await page.route("https://openrouter.ai/api/v1/models", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ data: [] }),
    }),
  );

  await stubInstallationStatus(page);

  // Bypass the first-run settings screen: mark settings configured with a dummy
  // Gemini (text) provider so the app routes straight to the chat screen. No
  // real key is needed — the conversation panel renders regardless.
  if (!chatSetUp) {
    return;
  }

  await page.addInitScript(() => {
    localStorage.setItem("producer_pal_settings_configured", "true");
    localStorage.setItem("producer_pal_current_provider", "gemini");
    localStorage.setItem(
      "producer_pal_provider_gemini",
      JSON.stringify({
        apiKey: "",
        model: "gemini-4-carbon",
        thinking: "Default",
        temperature: 1.0,
      }),
    );
  });
}

/**
 * Send a chat message and wait for the turn to be accepted (the input clears).
 * @param page - Playwright page
 * @param text - The message to send
 */
export async function sendChatMessage(page: Page, text: string): Promise<void> {
  const input = page.getByRole("textbox", { name: "Message" });

  await expect(input).toBeVisible();
  // Real keystrokes: `fill()` goes through Chromium's IME path, which
  // CodeMirror treats as a composition and then swallows the Enter.
  await input.click();
  await input.pressSequentially(text);
  await input.press("Enter");
  // The placeholder only renders while the editor is empty.
  await expect(input.locator(".cm-placeholder")).toBeVisible();
}

/**
 * Open the conversation history side panel and wait for it to render.
 * @param page - Playwright page
 */
export async function openHistoryPanel(page: Page): Promise<void> {
  await page
    .getByRole("button", { name: "Toggle conversation history" })
    .click();
  await expect(page.getByTestId("conversation-item").first()).toBeVisible();
}

// Keep in step with DB_VERSION in webui/src/lib/conversation-db-open.ts.
const CONVERSATIONS_DB_VERSION = 1;

/**
 * Seed the conversations IndexedDB with the given records. Creates the object
 * store if the app hasn't already (idempotent with the app's own open).
 * @param page - Playwright page
 * @param conversations - Conversation records to write
 */
export async function seedConversations(
  page: Page,
  conversations: SeedConversation[],
): Promise<void> {
  await page.evaluate(
    async ({ records, version }) => {
      await new Promise<void>((resolve, reject) => {
        const req = indexedDB.open("producer-pal-conversations", version);

        req.onupgradeneeded = () => {
          const db = req.result;

          if (!db.objectStoreNames.contains("conversations")) {
            const store = db.createObjectStore("conversations", {
              keyPath: "id",
            });

            store.createIndex("updatedAt", "updatedAt");
          }
        };

        req.onsuccess = () => {
          const db = req.result;
          const tx = db.transaction("conversations", "readwrite");

          for (const record of records) {
            tx.objectStore("conversations").put(record);
          }

          tx.oncomplete = () => {
            db.close();
            resolve();
          };

          tx.onerror = () => reject(tx.error);
        };

        req.onerror = () => reject(req.error);
      });
    },
    { records: conversations, version: CONVERSATIONS_DB_VERSION },
  );
}

/**
 * Read all conversation records back out of IndexedDB to assert persistence.
 * @param page - Playwright page
 * @returns All stored conversation records
 */
export async function readConversationsFromDb(
  page: Page,
): Promise<SeedConversation[]> {
  return page.evaluate(async () => {
    return new Promise<SeedConversation[]>((resolve, reject) => {
      const req = indexedDB.open("producer-pal-conversations");
      let missing = false;

      // No version asked for, so a missing DB would be created empty (at v1,
      // which the app's upgrade would then have to repair). Abort instead.
      req.onupgradeneeded = (event) => {
        if (event.oldVersion === 0) {
          missing = true;
          req.transaction?.abort();
        }
      };

      req.onsuccess = () => {
        const db = req.result;
        const tx = db.transaction("conversations", "readonly");
        const getAll = tx.objectStore("conversations").getAll();

        getAll.onsuccess = () => {
          db.close();
          resolve(getAll.result as SeedConversation[]);
        };

        getAll.onerror = () => reject(getAll.error);
      };

      req.onerror = () => (missing ? resolve([]) : reject(req.error));
    });
  });
}

/**
 * A streamed OpenAI-style chat reply of one assistant message.
 * @param text - The assistant's reply
 * @returns The event-stream body
 */
export function streamedChatReply(text: string): string {
  const chunks = [
    { delta: { role: "assistant", content: text } },
    { delta: {}, finish_reason: "stop" },
  ].map((choice) => ({
    id: "stub",
    object: "chat.completion.chunk",
    created: 0,
    model: "stub",
    choices: [{ index: 0, finish_reason: null, ...choice }],
  }));

  return `${chunks.map((c) => `data: ${JSON.stringify(c)}\n\n`).join("")}data: [DONE]\n\n`;
}

// --- Helpers below main exports ---

interface JsonRpcMessage {
  jsonrpc: "2.0";
  id?: string | number;
  method?: string;
  params?: { protocolVersion?: string };
}

const STUB_TOOLS = [
  {
    name: "ppal-connect",
    title: "Producer Pal: Connect",
    description: "Stubbed tool for UI tests.",
    inputSchema: { type: "object", properties: {} },
  },
];

/**
 * Fulfill MCP transport requests with canned JSON-RPC responses so the
 * StreamableHTTP client connects and lists tools without a real server.
 * @param route - The intercepted route
 */
async function fulfillMcp(route: Route): Promise<void> {
  const request = route.request();
  const method = request.method();

  // The SDK opens a GET SSE stream and may DELETE the session on close. The
  // real device returns 405 on GET; either is fine here (no request payload).
  if (method === "GET") {
    await route.fulfill({ status: 405, contentType: "text/plain", body: "" });

    return;
  }

  if (method === "DELETE") {
    await route.fulfill({ status: 202, body: "" });

    return;
  }

  const body = request.postDataJSON() as JsonRpcMessage | JsonRpcMessage[];
  const messages = Array.isArray(body) ? body : [body];
  const requests = messages.filter((m) => m?.id != null && m.method);

  // Pure notifications (e.g. notifications/initialized) carry no id — ack them.
  if (requests.length === 0) {
    await route.fulfill({ status: 202, body: "" });

    return;
  }

  const responses = requests.map(buildRpcResponse);

  await route.fulfill({
    status: 200,
    contentType: "application/json",
    headers: { "mcp-session-id": "ui-test-session" },
    body: JSON.stringify(Array.isArray(body) ? responses : responses[0]),
  });
}

/**
 * Build a JSON-RPC result for a single request message.
 * @param message - The JSON-RPC request
 * @returns A JSON-RPC response object
 */
function buildRpcResponse(message: JsonRpcMessage): unknown {
  if (message.method === "initialize") {
    return {
      jsonrpc: "2.0",
      id: message.id,
      result: {
        protocolVersion: message.params?.protocolVersion ?? "2025-06-18",
        capabilities: { tools: {} },
        serverInfo: { name: "producer-pal-ui-test-stub", version: "0.0.0" },
      },
    };
  }

  if (message.method === "tools/list") {
    return { jsonrpc: "2.0", id: message.id, result: { tools: STUB_TOOLS } };
  }

  return { jsonrpc: "2.0", id: message.id, result: {} };
}
