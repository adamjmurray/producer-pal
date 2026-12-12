// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import net, { type AddressInfo } from "node:net";

const INITIALIZE_RESULT =
  '{"result":{"protocolVersion":"2025-03-26","capabilities":{},"serverInfo":{"name":"fake","version":"1"}},"jsonrpc":"2.0","id":0}';
const SSE_BODY = `event: message\ndata: ${INITIALIZE_RESULT}\n\n`;

// What Norton Safe Web was seen to do: the header still says chunked, but the
// body has no chunk framing.
const ALTERED_REPLY = `HTTP/1.1 200 OK\r\ncontent-type: text/event-stream\r\ntransfer-encoding: chunked\r\n\r\n${SSE_BODY}`;
const INTACT_REPLY = `HTTP/1.1 200 OK\r\ncontent-type: text/event-stream\r\ncontent-length: ${SSE_BODY.length}\r\nconnection: close\r\n\r\n${SSE_BODY}`;

export interface FakeDevice {
  /** The MCP URL the fake answers at */
  url: string;
  close: () => Promise<void>;
}

/**
 * A raw TCP server that answers every request with one canned HTTP reply, or
 * accepts connections and never replies.
 * @param kind - "altered" for a reply with broken chunk framing, "intact" for a
 *   readable one, "silent" for none at all
 * @returns The fake's URL and how to stop it
 */
export async function fakeDevice(
  kind: "altered" | "intact" | "silent",
): Promise<FakeDevice> {
  const sockets = new Set<net.Socket>();
  const server = net.createServer((socket) => {
    sockets.add(socket);
    socket.on("error", () => {});
    socket.on("close", () => sockets.delete(socket));
    socket.once("data", () => {
      if (kind !== "silent") {
        socket.write(kind === "altered" ? ALTERED_REPLY : INTACT_REPLY);
      }
    });
  });

  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));

  const { port } = server.address() as AddressInfo;

  return {
    url: `http://127.0.0.1:${port}/mcp`,
    close: async () => {
      for (const socket of sockets) {
        socket.destroy();
      }

      await new Promise((resolve) => server.close(resolve));
    },
  };
}

/**
 * @returns An MCP URL on this machine that nothing is listening at
 */
export async function unusedUrl(): Promise<string> {
  const device = await fakeDevice("intact");

  await device.close();

  return device.url;
}
