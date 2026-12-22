// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { type Client } from "@modelcontextprotocol/sdk/client/index.js";
import { expect } from "vitest";
import {
  getToolErrorMessage,
  getToolWarnings,
  isToolError,
  parseToolResult,
  parseToolResultWithWarnings,
  sleep,
} from "../../mcp-test-helpers.ts";

export interface ParamInfo {
  id?: string;
  name: string;
  value?: number | string;
  min?: number;
  max?: number;
  /** Resolved from the device's `optionLists` when the read shared the list;
   * absent on an Off/On toggle, which the read doesn't list options for. */
  options?: (string | number)[];
  alsoAccepts?: string;
}

/** A param as the read gives it: a shared list is named, not spelled out. */
type ReadParamInfo = ParamInfo & { optionList?: string };

/**
 * Read one parameter off a device by name.
 * @param client - Connected MCP client
 * @param deviceId - Device to read
 * @param name - Parameter name
 * @returns The parameter as ppal-read-device reports it
 */
export async function readParam(
  client: Client,
  deviceId: string,
  name: string,
): Promise<ParamInfo> {
  const device = parseToolResult<{
    optionLists?: Record<string, (string | number)[]>;
    parameters?: ReadParamInfo[];
  }>(
    await client.callTool({
      name: "ppal-read-device",
      arguments: {
        id: deviceId,
        include: ["params", "param-values"],
        paramSearch: name,
      },
    }),
  );
  const found = (device.parameters ?? []).find((param) => param.name === name);

  expect(found, `no parameter named "${name}"`).toBeDefined();

  const { optionList, ...param } = found as ReadParamInfo;

  if (optionList != null) {
    param.options = device.optionLists?.[optionList];
  }

  return param;
}

/** One `params` entry, as create-device and update-device report it. */
export interface ParamResultEntry {
  id?: string;
  /** Absent on a skip for a param the call addressed by id. */
  name?: string;
  value?: unknown;
  /** False only on a param nothing was written to */
  ok?: boolean;
  detail?: string;
}

/**
 * Send one device-tool call and read back the `params` it reports.
 * @param client - Connected MCP client
 * @param tool - The tool to call (ppal-update-device or ppal-create-device)
 * @param args - The tool arguments
 * @returns One entry per param sent, and the warnings the call raised
 */
export async function callForParams(
  client: Client,
  tool: string,
  args: Record<string, unknown>,
): Promise<{ entries: ParamResultEntry[]; warnings: string[] }> {
  const { data, warnings } = parseToolResultWithWarnings<{
    params?: ParamResultEntry[];
  }>(await client.callTool({ name: tool, arguments: args }));

  return { entries: data.params ?? [], warnings };
}

/**
 * Send one device-tool call expected to fail, as it does when no param landed
 * and nothing else was asked. Asserts it warned nothing.
 * @param client - Connected MCP client
 * @param tool - The tool to call
 * @param args - The tool arguments
 * @returns The error message
 */
export async function callForParamError(
  client: Client,
  tool: string,
  args: Record<string, unknown>,
): Promise<string> {
  const result = await client.callTool({ name: tool, arguments: args });

  expect(getToolWarnings(result)).toStrictEqual([]);
  expect(isToolError(result)).toBe(true);

  return getToolErrorMessage(result);
}

/**
 * Assert a two-param write answered with one entry each: the name that reached
 * nothing as a skip, the one that was written, and no warning. The written one
 * carries a `value` only where Live kept a different one, so pass `value` only
 * then.
 * @param result - What callForParams returned
 * @param missing - The name that was to reach nothing
 * @param landed - The param that was written, and the value Live kept if it
 *   isn't the one asked for
 */
export function expectSkipThenValue(
  result: { entries: ParamResultEntry[]; warnings: string[] },
  missing: string,
  landed: { name: string; value?: unknown },
): void {
  expect(result.entries).toStrictEqual([
    {
      name: missing,
      ok: false,
      detail: expect.stringContaining("not found on"),
    },
    { id: expect.any(String), ...landed },
  ]);
  expect(result.warnings).toStrictEqual([]);
}

/**
 * Read a param's raw value and raw range through ppal-live-api. The test must
 * turn that tool on first: `setConfig({ liveApiEnabled: true })`.
 * @param client - Connected MCP client
 * @param paramId - The param's id
 * @returns Its raw value, min and max
 */
export async function readRawParam(
  client: Client,
  paramId: string,
): Promise<{ value: number; min: number; max: number }> {
  const { results } = parseToolResult<{ results: unknown[] }>(
    await client.callTool({
      name: "ppal-live-api",
      arguments: {
        path: `id ${paramId}`,
        operations: ["value", "min", "max"].map((property) => ({
          type: "get-property",
          property,
        })),
      },
    }),
  );
  const [value, min, max] = results.map(Number) as [number, number, number];

  return { value, min, max };
}

/**
 * Write one param with ppal-update-device, then read its raw value back. Needs
 * ppal-live-api on, as {@link readRawParam} does.
 * @param client - Connected MCP client
 * @param deviceId - The device
 * @param name - The param's name
 * @param value - The value to write
 * @returns The call's `params` entries, the param's id, and its raw value and
 *   range
 */
export async function writeThenReadRaw(
  client: Client,
  deviceId: string,
  name: string,
  value: string,
): Promise<{
  entries: ParamResultEntry[];
  paramId: string;
  raw: { value: number; min: number; max: number };
}> {
  const { entries } = await callForParams(client, "ppal-update-device", {
    id: deviceId,
    params: [{ name, value }],
  });

  await sleep(100);

  const paramId = String(entries[0]?.id);

  return { entries, paramId, raw: await readRawParam(client, paramId) };
}
