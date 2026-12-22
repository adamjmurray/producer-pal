// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { type ListToolsResult } from "@modelcontextprotocol/sdk/types.js";
import { vi } from "vitest";
import { createMcpServer } from "#src/mcp-server/create-mcp-server.ts";

type McpServerProfile = NonNullable<Parameters<typeof createMcpServer>[1]>;

/**
 * Connect a client to an in-memory server whose Live API call records its args.
 * @param profile - Server options
 * @returns The client, the recorded Live API calls, and every message the
 *   client received, as it came off the wire
 */
export async function connectMcpClient(
  profile: McpServerProfile = {},
): Promise<{
  client: Client;
  callLiveApi: ReturnType<typeof vi.fn>;
  received: unknown[];
}> {
  const callLiveApi = vi.fn(() =>
    Promise.resolve({ content: [{ type: "text", text: "ok" }] }),
  );
  const server = createMcpServer(callLiveApi, {
    ...profile,
    liveApiEnabled: true,
  });
  const { client, clientTransport } = await connectClient(server);

  return { client, callLiveApi, received: recordReceived(clientTransport) };
}

/**
 * Keep each message the client receives as it came off the wire, JSON-encoded
 * and decoded as the device's HTTP transport does. The client's own parse
 * reorders a schema's keys.
 * @param clientTransport - The client's transport
 * @returns The messages, filled in as they arrive
 */
function recordReceived(clientTransport: InMemoryTransport): unknown[] {
  const received: unknown[] = [];
  const onmessage = clientTransport.onmessage;

  clientTransport.onmessage = (message, extra) => {
    received.push(JSON.parse(JSON.stringify(message)));
    onmessage?.(message, extra);
  };

  return received;
}

/**
 * List tools through a real MCP client, which validates the result.
 * @param server - The server to list
 * @returns The tools as they came off the wire
 */
export async function listWireTools(
  server: Parameters<typeof connectClient>[0],
): Promise<ListToolsResult["tools"]> {
  const { client, clientTransport } = await connectClient(server);
  const received = recordReceived(clientTransport);

  await client.listTools();
  await client.close();

  return (received.at(-1) as { result: ListToolsResult }).result.tools;
}

/**
 * Connect a client to the given server over an in-memory transport.
 * @param server - The server to connect to
 * @returns The connected client and its transport
 */
export async function connectClient(
  server: ReturnType<typeof createMcpServer>,
): Promise<{ client: Client; clientTransport: InMemoryTransport }> {
  const [clientTransport, serverTransport] =
    InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "test", version: "0" });

  await Promise.all([
    server.connect(serverTransport),
    client.connect(clientTransport),
  ]);

  return { client, clientTransport };
}
