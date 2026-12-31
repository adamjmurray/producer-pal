// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { VERSION } from "#src/shared/config.ts";
import { inOrderFetch } from "#src/shared/mcp/in-order-fetch.ts";
import { checkReply } from "./check-reply.ts";
import {
  type BridgeOptions,
  requestHeaderTransportOptions,
} from "../portal-settings.ts";

export interface DeviceClient {
  client: Client;
  transport: StreamableHTTPClientTransport;
}

/**
 * Build the MCP client and transport for the device, not yet connected.
 *
 * Every setting rides on every request as a header, so they narrow (or widen)
 * this client's tools/list, its tool schemas, and the skills fragments its
 * ppal-connect blob carries, without touching the device's global config.
 * @param url - The device's MCP URL
 * @param options - The portal's resolved options
 * @param replyAltered - The check for replies damaged on the way
 * @returns The client and its transport
 */
export function createDeviceClient(
  url: URL,
  options: BridgeOptions,
  replyAltered: (mcpUrl: string) => Promise<boolean> = async (mcpUrl) =>
    (await checkReply(mcpUrl)) === "altered",
): DeviceClient {
  const transport = new StreamableHTTPClientTransport(url, {
    ...requestHeaderTransportOptions(options),
    fetch: inOrderFetch(),
  });
  const client = new Client({ name: "producer-pal-portal", version: VERSION });
  let checked = false;

  // A reply the transport can't read leaves the request waiting out its whole
  // timeout (60 s for a connect), longer than MCP clients wait for us. Closing
  // fails it now, so the caller gets to say what is wrong.
  transport.onerror = () => {
    if (checked) {
      return;
    }

    checked = true;
    void replyAltered(url.href).then(async (altered) => {
      if (altered) {
        await client.close().catch(() => {});
      }
    });
  };

  return { client, transport };
}
