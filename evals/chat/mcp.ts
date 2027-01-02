// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

/**
 * MCP tool bridge for AI SDK.
 * Connects to MCP server and creates AI SDK ToolSet from available tools.
 */

import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { type ToolSet, jsonSchema } from "ai";
import { evalMcpHeaders } from "#evals/chat/eval-mcp-headers.ts";
import { MCP_URL } from "#evals/shared/mcp-url.ts";
import {
  BUILT_IN_CLIENT_HEADER,
  CLIENT_TOOL_TIMEOUT_MS,
} from "#src/shared/config.ts";
import { inOrderFetch } from "#src/shared/mcp/in-order-fetch.ts";
import { parseCompactJSLiteral } from "#src/shared/mcp/compact-parser.ts";
import {
  audioNotPassedNote,
  replaceAudioBlocks,
} from "#src/shared/mcp-responses.ts";
import { mcpResultText } from "./shared/mcp-result-text.ts";

const MCP_CLIENT_NAME = "producer-pal-chat";
const MCP_CLIENT_VERSION = "1.0.0";

/** MCP connection with client and transport */
export interface McpConnection {
  client: Client;
  transport: StreamableHTTPClientTransport;
}

/** Result of creating AI SDK tools from MCP */
export interface McpTools {
  tools: ToolSet;
  mcpClient: Client;
  /**
   * Ids of the tool calls whose MCP result came back with `isError: true`.
   *
   * Out of band because `execute` has to keep returning `result.content`
   * unchanged — that value is serialized into the model's context, so folding
   * the flag into it would shift every eval score.
   */
  erroredToolCallIds: Set<string>;
}

/** Options for {@link connectMcp} */
export interface ConnectMcpOptions {
  /**
   * Extra HTTP headers sent on every request this connection makes. The point
   * is the per-request `x-producer-pal-*` headers (disabled tools, small-model
   * mode, notation): they are scoped to one caller, so proving that takes a
   * second connection carrying different ones.
   */
  headers?: Record<string, string>;
}

/**
 * Connect to an MCP server (raw connection without AI SDK tools).
 * Used by e2e tests and eval assertions that need direct MCP access.
 *
 * @param url - MCP server URL
 * @param options - Connection options ({@link ConnectMcpOptions})
 * @param options.headers - Extra HTTP headers for every request
 * @returns MCP connection with client and transport
 */
export async function connectMcp(
  url: string = MCP_URL,
  { headers }: ConnectMcpOptions = {},
): Promise<McpConnection> {
  const transport = new StreamableHTTPClientTransport(new URL(url), {
    ...(headers && { requestInit: { headers } }),
    fetch: inOrderFetch(),
  });
  const client = new Client({
    name: MCP_CLIENT_NAME,
    version: MCP_CLIENT_VERSION,
  });

  await client.connect(transport);

  return { client, transport };
}

/**
 * Create AI SDK-compatible tools from an MCP server connection.
 * Each tool's execute function delegates to mcpClient.callTool().
 *
 * @param url - MCP server URL
 * @param sampleAudio - Whether to turn sample audio on
 * @returns AI SDK tools, the underlying MCP client, and the errored-call id set
 */
export async function createMcpTools(
  url: string = MCP_URL,
  sampleAudio?: boolean,
): Promise<McpTools> {
  // Asks for the longer built-in timeout, which BuiltInClient's calls outlast.
  // connectMcp doesn't send it: its callers use the SDK's 60s default.
  const transport = new StreamableHTTPClientTransport(new URL(url), {
    requestInit: {
      headers: {
        ...evalMcpHeaders(sampleAudio),
        [BUILT_IN_CLIENT_HEADER]: "true",
      },
    },
    fetch: inOrderFetch(),
  });
  const mcpClient = new BuiltInClient({
    name: MCP_CLIENT_NAME,
    version: MCP_CLIENT_VERSION,
  });

  await mcpClient.connect(transport);

  const toolsResult = await mcpClient.listTools();
  const tools: ToolSet = {};
  const erroredToolCallIds = new Set<string>();

  for (const t of toolsResult.tools) {
    tools[t.name] = {
      description: t.description,
      inputSchema: jsonSchema(
        t.inputSchema as Parameters<typeof jsonSchema>[0],
      ),
      execute: async (
        args: Record<string, unknown>,
        // The AI SDK's ToolExecutionOptions; only the id is needed here.
        { toolCallId }: { toolCallId: string },
      ) => {
        const result = await mcpClient.callTool({
          name: t.name,
          arguments: args,
        });

        if (result.isError === true) {
          erroredToolCallIds.add(toolCallId);
        }

        // Otherwise unchanged on purpose: this is what the model sees.
        return replaceAudioBlocks(
          result.content as Array<{ type: string }>,
          audioNotPassedNote,
        );
      },
    };
  }

  return { tools, mcpClient, erroredToolCallIds };
}

/**
 * A client whose tool calls outlast the built-in timeout, so seeds and
 * assertions that call it directly don't give up before the server answers.
 */
class BuiltInClient extends Client {
  override callTool(
    params: Parameters<Client["callTool"]>[0],
    resultSchema?: Parameters<Client["callTool"]>[1],
    options?: Parameters<Client["callTool"]>[2],
  ): ReturnType<Client["callTool"]> {
    return super.callTool(params, resultSchema, {
      timeout: CLIENT_TOOL_TIMEOUT_MS,
      ...options,
    });
  }
}

/**
 * Extract text content from an MCP tool call result
 *
 * The payload only — relayed `WARNING:` blocks sit in the content items after
 * it and are read with `mcpResultWarnings`. Keeping them out is what lets
 * callers hand this straight to `parseToolResult`.
 *
 * @param result - The result from an MCP callTool invocation
 * @returns The text content from the first content item, or empty string
 */
export function extractToolResultText(result: unknown): string {
  return mcpResultText(result);
}

/**
 * Parse an MCP tool-result string that may be JSON (the `json-on` profile / MCP
 * Inspector) OR the server's default compact JS-literal format. Tries native
 * JSON first, then the compact parser. Throws if the text is neither — callers
 * that want a graceful fallback should wrap this in try/catch.
 *
 * @param text - The tool result text (e.g. from extractToolResultText)
 * @returns The parsed value
 */
export function parseToolResult(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return parseCompactJSLiteral(text);
  }
}
