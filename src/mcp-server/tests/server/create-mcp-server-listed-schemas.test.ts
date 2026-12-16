// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { type CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { createMcpServer } from "#src/mcp-server/create-mcp-server.ts";
import {
  connectClient,
  connectMcpClient,
} from "#src/mcp-server/tests/server/mcp-client-test-helpers.ts";

type Profile = NonNullable<Parameters<typeof createMcpServer>[1]>;

const PROFILES: Array<[string, Profile]> = [
  ["default", {}],
  ["small-model", { smallModelMode: true }],
  ["midi-json", { notation: "midi-json" }],
];

describe("tools/list schemas", () => {
  it.each(PROFILES)(
    "leaves $schema and a top-level additionalProperties off every tool (%s)",
    async (_label, profile) => {
      const { client, received } = await connectMcpClient(profile);
      const { tools } = await client.listTools();

      expect(tools.length).toBeGreaterThan(0);

      for (const tool of tools) {
        expect(tool.inputSchema).not.toHaveProperty("$schema");
        expect(tool.inputSchema).not.toHaveProperty("additionalProperties");
        expect(tool.inputSchema.type).toBe("object");
      }

      // The wire carries no $schema either, not just the client's parse of it.
      expect(JSON.stringify(received)).not.toContain("json-schema.org");
      expect(JSON.stringify(received)).not.toContain("additionalProperties");
    },
  );

  it("raises Claude Code's result-size limit on ppal-connect", async () => {
    // Over the default, Claude Code hands the model a file path instead of the
    // Skills.
    const { client } = await connectMcpClient();
    const { tools } = await client.listTools();
    const connect = tools.find((tool) => tool.name === "ppal-connect");

    expect(connect?._meta).toStrictEqual({
      "anthropic/maxResultSizeChars": 500_000,
    });
  });

  it("offers ppal-connect versionCheck, except in small-model mode", async () => {
    const connectParams = async (profile: Profile): Promise<string[]> => {
      const { client } = await connectMcpClient(profile);
      const { tools } = await client.listTools();
      const connect = tools.find((tool) => tool.name === "ppal-connect");

      return Object.keys(connect?.inputSchema.properties ?? {});
    };

    expect(await connectParams({})).toStrictEqual(["versionCheck"]);
    expect(await connectParams({ smallModelMode: true })).toStrictEqual([]);
  });

  it("answers a small model's versionCheck with a full connect", async () => {
    const { client, callLiveApi } = await connectMcpClient({
      smallModelMode: true,
    });
    const result = (await client.callTool({
      name: "ppal-connect",
      arguments: { versionCheck: true },
    })) as CallToolResult;

    expect(callLiveApi).toHaveBeenCalledWith(
      "ppal-connect",
      {},
      expect.anything(),
    );
    expect(JSON.stringify(result.content)).toContain(
      "ignored unexpected argument(s): versionCheck",
    );
  });

  it("still lets an unknown argument reach the handler", async () => {
    const { client } = await connectMcpClient();
    const result = (await client.callTool({
      name: "ppal-update-track",
      arguments: { path: "t5", bogus: 1 },
    })) as CallToolResult;
    const text = result.content
      .map((part) => (part.type === "text" ? part.text : ""))
      .join("\n");

    expect(result.isError).toBeUndefined();
    expect(text).toContain("ignored unexpected argument(s): bogus");
  });

  it("builds a server with no tools registered", () => {
    expect(() =>
      createMcpServer(() => Promise.resolve({}), { tools: [] }),
    ).not.toThrow();
  });

  it("keeps an additionalProperties that is not an empty object", async () => {
    const server = createMcpServer(() => Promise.resolve({}), {
      tools: ["ppal-connect"],
    });

    server.registerTool(
      "strict-tool",
      { inputSchema: z.strictObject({ a: z.string() }) },
      () => ({ content: [{ type: "text" as const, text: "ok" }] }),
    );

    const { client } = await connectClient(server);
    const { tools } = await client.listTools();

    const strict = tools.find((tool) => tool.name === "strict-tool");

    expect(strict?.inputSchema.additionalProperties).toBe(false);
    expect(strict?.inputSchema).not.toHaveProperty("$schema");
  });
});
