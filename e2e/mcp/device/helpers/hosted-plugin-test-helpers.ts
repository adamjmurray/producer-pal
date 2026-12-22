// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// What the E2E suites for hosted plug-ins share.

import {
  createMidiTrack,
  type McpTestContext,
  parseToolResult,
  sleep,
} from "../../mcp-test-helpers";
import {
  HOSTING_NEEDS,
  skipBeforeLive,
} from "../../workflow/helpers/server-capability-test-helpers";

/** Live closes an undo step after about this long without a change. */
export const UNDO_SETTLE_MS = 5000;

/** A duplicated wrapper restores its plug-in a moment after it appears. */
const RESTORE_MS = 3000;

export interface HostedDevice {
  id: string;
  path: string;
  type: string;
  hosted?: boolean;
  format?: string;
  paramCount?: number;
  name?: string;
  detail?: string;
  parameters?: { id: string; name: string; value?: string }[];
}

/**
 * What a hosted device shows for a param.
 * @param device - The device, read with that param
 * @param name - The param's name
 * @returns The shown value, or undefined when the device has no such param
 */
function shownValue(device: HostedDevice, name: string): string | undefined {
  return device.parameters?.find((param) => param.name === name)?.value;
}

/**
 * Tool-calling helpers for a suite of hosted plug-ins. The suite skips on Live
 * before 12.4, which can't host, unless `hosts` is false.
 * @param ctx - The suite's MCP test context
 * @param options - `hosts: false` for a suite that only loads plug-ins
 * @param options.hosts - Whether the suite hosts a plug-in
 * @returns Helpers that call tools, host a plug-in, read it and duplicate it
 */
export function hostedPluginHelpers(
  ctx: McpTestContext,
  options: { hosts?: boolean } = {},
) {
  /**
   * Call a tool and parse its result.
   * @param name - Tool name
   * @param args - Tool args
   * @returns The parsed result
   */
  async function call<T>(name: string, args: Record<string, unknown>) {
    return parseToolResult<T>(
      await ctx.client!.callTool({ name, arguments: args }),
    );
  }

  /**
   * Host a plug-in at the end of a new MIDI track.
   * @param deviceName - The plug-in's name in Live's browser
   * @param extra - More create-device args
   * @returns The track index, the device's path and the create entry's count
   */
  async function hostOnNewTrack(
    deviceName: string,
    extra: Record<string, unknown> = {},
  ): Promise<{
    track: number;
    path: string;
    hosted?: boolean;
    format?: string;
    paramCount?: number;
  }> {
    const track = await createMidiTrack(ctx.client!);
    const created = await call<{
      path: string;
      hosted?: boolean;
      format?: string;
      paramCount?: number;
    }>("ppal-create-device", {
      deviceName,
      hosted: true,
      path: `t${track}/d+`,
      ...extra,
    });

    return {
      track,
      path: created.path,
      hosted: created.hosted,
      format: created.format,
      paramCount: created.paramCount,
    };
  }

  /**
   * Host a plug-in on a new MIDI track, with a four-bar clip in its first slot.
   * @param deviceName - The plug-in's name in Live's browser
   * @returns The track index, the device's path and the clip's id
   */
  async function hostWithClip(
    deviceName: string,
  ): Promise<{ track: number; path: string; clipId: string }> {
    const { track, path } = await hostOnNewTrack(deviceName);
    const clip = await call<{ id: string }>("ppal-create-clip", {
      path: `t${track}/s0`,
      notes: "C3 1|1",
      length: "4bar",
    });

    return { track, path, clipId: clip.id };
  }

  /**
   * List the plug-ins Live's browser shows for a search.
   * @param query - Name filter
   * @param format - Only this format, like "AU"
   * @returns The plug-ins
   */
  async function listPlugins(
    query: string,
    format?: string,
  ): Promise<{ name: string; format: string }[]> {
    const { plugins } = await call<{
      plugins: { name: string; format: string }[];
    }>("ppal-library", {
      action: "list-plugins",
      query,
      ...(format != null && { format }),
    });

    return plugins;
  }

  /**
   * Read a device's params whose names match.
   * @param path - The device's path
   * @param paramSearch - Name filter
   * @returns The device
   */
  function readDevice(path: string, paramSearch?: string) {
    return call<HostedDevice>("ppal-read-device", {
      path,
      ...(paramSearch && { include: ["param-values"], paramSearch }),
    });
  }

  /**
   * Read what a device shows for one param.
   * @param path - The device's path
   * @param name - The param's name
   * @returns The shown value
   */
  async function readParam(
    path: string,
    name: string,
  ): Promise<string | undefined> {
    return shownValue(await readDevice(path, name), name);
  }

  /**
   * Duplicate a track and wait for its wrappers to restore their plug-ins.
   * @param track - Track index
   * @returns The copy's path
   */
  async function duplicateTrack(track: number): Promise<string> {
    const copy = await call<{ path: string }>("ppal-duplicate", {
      type: "track",
      path: `t${track}`,
    });

    await sleep(RESTORE_MS);

    return copy.path;
  }

  /**
   * Duplicate a track, then read the copy's counterpart of a device on it.
   * @param track - Index of the track to duplicate
   * @param path - The original device's path
   * @param paramSearch - Name filter
   * @returns The copy's device
   */
  async function readDeviceOnCopy(
    track: number,
    path: string,
    paramSearch?: string,
  ) {
    const copy = await duplicateTrack(track);

    return readDevice(`${copy}/${path.split("/").at(-1)}`, paramSearch);
  }

  /**
   * Duplicate a track, then read what the copy's counterpart of a device shows
   * for one param.
   * @param track - Index of the track to duplicate
   * @param path - The original device's path
   * @param name - The param's name
   * @returns The shown value on the copy
   */
  async function readParamOnCopy(
    track: number,
    path: string,
    name: string,
  ): Promise<string | undefined> {
    return shownValue(await readDeviceOnCopy(track, path, name), name);
  }

  if (options.hosts !== false) {
    skipBeforeLive(ctx, "12.4", HOSTING_NEEDS);
  }

  return {
    call,
    hostOnNewTrack,
    hostWithClip,
    listPlugins,
    readDevice,
    readParam,
    readParamOnCopy,
    duplicateTrack,
    readDeviceOnCopy,
  };
}
