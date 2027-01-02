// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { SMALL_MODEL_MODE_CAPABILITY, VERSION } from "#src/shared/config.ts";
import { GEN_UI_TOOL_ID, isGenUiEnabled } from "#src/shared/gen-ui-types.ts";
import { type Notation } from "#src/shared/notation.ts";
import { toolDefDelete } from "#src/tools/actions/delete/delete.def.ts";
import { toolDefDuplicate } from "#src/tools/actions/duplicate/duplicate.def.ts";
import { toolDefLiveApi } from "#src/tools/advanced/live-api.def.ts";
import { toolDefPluginHost } from "#src/tools/advanced/plugin-host/plugin-host.def.ts";
import { toolDefCreateClip } from "#src/tools/clip/create/create-clip.def.ts";
import { toolDefReadClip } from "#src/tools/clip/read/read-clip.def.ts";
import { toolDefUpdateClip } from "#src/tools/clip/update/update-clip.def.ts";
import { toolDefConnect } from "#src/tools/core/connect.def.ts";
import { toolDefContext } from "#src/tools/core/context.def.ts";
import { toolDefManage } from "#src/tools/core/manage.def.ts";
import { toolDefCreateDevice } from "#src/tools/device/create/create-device.def.ts";
import { toolDefReadDevice } from "#src/tools/device/read/read-device.def.ts";
import { toolDefUpdateDevice } from "#src/tools/device/update/update-device.def.ts";
import { toolDefReadLiveSet } from "#src/tools/live-set/read-live-set.def.ts";
import { toolDefUpdateLiveSet } from "#src/tools/live-set/update-live-set.def.ts";
import { toolDefCreateScene } from "#src/tools/scene/create-scene.def.ts";
import { toolDefReadScene } from "#src/tools/scene/read-scene.def.ts";
import { toolDefUpdateScene } from "#src/tools/scene/update-scene.def.ts";
import { toolDefUi } from "#src/tools/ui/ui.def.ts";
import { toolDefLibrary } from "#src/tools/session/library.def.ts";
import { toolDefListen } from "#src/tools/session/listen.def.ts";
import { toolDefPlayback } from "#src/tools/session/playback.def.ts";
import { toolDefSelect } from "#src/tools/session/select.def.ts";
import {
  isOfferedInMode,
  type ToolDefFunction,
} from "#src/tools/shared/tool-framework/define-tool.ts";
import { resolveToolSchema } from "#src/tools/shared/tool-framework/resolve-tool-schema.ts";
import { toolDefCreateTrack } from "#src/tools/track/create/create-track.def.ts";
import { toolDefReadTrack } from "#src/tools/track/read/read-track.def.ts";
import { toolDefUpdateTrack } from "#src/tools/track/update/update-track.def.ts";
import { trimListedInputSchema } from "#src/tools/shared/schema/listed-input-schema.ts";
import { type RequestOverrides } from "./helpers/request-overrides/request-overrides.ts";

export type CallLiveApiFunction = (
  tool: string,
  args: object,
  overrides?: RequestOverrides,
) => Promise<object>;

export const STANDARD_TOOL_DEFS: ToolDefFunction[] = [
  toolDefConnect,
  toolDefContext,
  toolDefManage,
  toolDefReadLiveSet,
  toolDefUpdateLiveSet,
  toolDefReadTrack,
  toolDefCreateTrack,
  toolDefUpdateTrack,
  toolDefReadScene,
  toolDefCreateScene,
  toolDefUpdateScene,
  toolDefReadClip,
  toolDefCreateClip,
  toolDefUpdateClip,
  toolDefReadDevice,
  toolDefCreateDevice,
  toolDefUpdateDevice,
  toolDefDelete,
  toolDefDuplicate,
  toolDefSelect,
  toolDefPlayback,
  toolDefLibrary,
];

/**
 * Tools offered only when the Direct Live API opt-in is on. The plug-in host
 * debug tool rides on ppal-live-api's gate and whitelist entry: it is on
 * exactly when ppal-live-api is. It is also compiled in only by a dev build
 * (ENABLE_LIVE_API), so a release build never carries it.
 */
const DIRECT_API_TOOLS: ToolDefFunction[] = [
  toolDefLiveApi,
  ...(process.env.ENABLE_LIVE_API === "true" ? [toolDefPluginHost] : []),
];

export const OPT_IN_TOOL_DEFS = [...DIRECT_API_TOOLS, toolDefListen];

/** All standard tool names (frozen). Opt-in tools like ppal-live-api are not included. */
export const TOOL_NAMES: readonly string[] = Object.freeze(
  STANDARD_TOOL_DEFS.map((td) => td.toolName),
);

/**
 * Union of params a small model never sees, across the standard tools it is
 * offered: the ones its mode hides (`smallModel: null`) plus the hidden ones no
 * mode publishes. Read off `resolveToolSchema`, the one place that answers "what
 * does the model get", so a retired param can't leak back in. The eval framework consults this
 * to SKIP (not fail) scenarios that depend on such a param — keeping
 * small-model scores apples-to-apples. NOTE: a flat union skips CONSERVATIVELY
 * — a shared param name hidden by only SOME tools skips every scenario
 * requiring that name. Two instances today: `name` (hidden on ppal-context
 * along with its memory scope, still live on the create/update tools) and
 * `trackIndex`/`sceneIndex` (alias params on ppal-create-clip, still published
 * on read-track, read-scene, select, create-track, create-scene). If a scenario
 * ever legitimately requires such a param on a tool that keeps it, the skip
 * check must become tool-scoped.
 */
export const SMALL_MODEL_EXCLUDED_PARAMS: ReadonlySet<string> = new Set(
  STANDARD_TOOL_DEFS.filter((td) => isOfferedInMode(td, true)).flatMap((td) => {
    const { inputSchema } = td.toolOptions;
    const { published } = resolveToolSchema(inputSchema, {
      smallModelMode: true,
    });

    return Object.keys(inputSchema).filter((key) => !(key in published));
  }),
);

/**
 * Standard tools small-model mode leaves out entirely (`omitInSmallModel`). The
 * eval framework skips scenarios that require one, since they can't pass there.
 */
export const SMALL_MODEL_HIDDEN_TOOLS: ReadonlySet<string> = new Set(
  STANDARD_TOOL_DEFS.filter((td) => !isOfferedInMode(td, true)).map(
    (td) => td.toolName,
  ),
);

interface CreateMcpServerOptions {
  smallModelMode?: boolean;
  liveApiEnabled?: boolean;
  sampleAudioEnabled?: boolean;
  tools?: string[];
  /**
   * Active notation (`config.notation`). Threaded to each tool so notation-keyed
   * description overrides (e.g. the `notes` param's format text) reflect the
   * notation in effect. Omitted ⇒ bar|beat default (no overrides applied).
   */
  notation?: Notation;
}

/**
 * Create and configure an MCP server instance
 *
 * @param callLiveApi - Function to call Live API
 * @param options - Configuration options
 * @returns Configured MCP server instance
 */
export function createMcpServer(
  callLiveApi: CallLiveApiFunction,
  options: CreateMcpServerOptions = {},
): McpServer {
  const {
    smallModelMode = false,
    liveApiEnabled = false,
    sampleAudioEnabled = false,
    tools,
    notation,
  } = options;
  const includedSet = tools ? new Set(tools) : null;
  const modes = {
    smallModelMode,
    notation,
    // On only when ppal-read-clip offers sample-audio to this caller, since
    // ppal-read-track points at it.
    sampleAudioEnabled:
      sampleAudioEnabled &&
      !smallModelMode &&
      (!includedSet || includedSet.has(toolDefReadClip.toolName)),
  };

  // The setting rides in the initialize result so a portal can read it over
  // /mcp (see SMALL_MODEL_MODE_CAPABILITY).
  const server = new McpServer(
    {
      name: "Ableton Live Producer Pal: AI tools for producing music in Ableton Live",
      version: VERSION,
    },
    {
      capabilities: {
        experimental: { [SMALL_MODEL_MODE_CAPABILITY]: { smallModelMode } },
      },
    },
  );

  for (const toolDef of STANDARD_TOOL_DEFS) {
    if (includedSet && !includedSet.has(toolDef.toolName)) {
      continue;
    }

    toolDef(server, callLiveApi, modes);
  }

  // Goes through the same tools whitelist as standard tools.
  if (
    isLiveApiToolActive(liveApiEnabled, smallModelMode) &&
    (!includedSet || includedSet.has(toolDefLiveApi.toolName))
  ) {
    for (const toolDef of DIRECT_API_TOOLS) {
      toolDef(server, callLiveApi, modes);
    }
  }

  if (includedSet?.has(toolDefListen.toolName)) {
    toolDefListen(server, callLiveApi, modes);
  }

  // Experimental ppal-ui, only in a build with ENABLE_GEN_UI.
  if (isGenUiEnabled() && (!includedSet || includedSet.has(GEN_UI_TOOL_ID))) {
    toolDefUi(server, callLiveApi, modes);
  }

  trimListedSchemas(server);

  return server;
}

type ListToolsHandler = (
  request: unknown,
  extra: unknown,
) => Promise<{ tools: Array<{ inputSchema?: Record<string, unknown> }> }>;

/**
 * Trim every tool's `inputSchema` in `tools/list` (see trimListedInputSchema).
 *
 * Call after the tools are registered: the SDK installs its `tools/list`
 * handler on the first registration, and the only way to wrap it is its private
 * handler table. An SDK change that moves the table fails the test that checks
 * `tools/list`.
 *
 * @param server - The MCP server whose tools are registered
 */
function trimListedSchemas(server: McpServer): void {
  const handlers = (
    server.server as unknown as {
      _requestHandlers: Map<string, ListToolsHandler>;
    }
  )._requestHandlers;
  const original = handlers.get("tools/list");

  // No tool registered, so the SDK never installed a handler.
  if (original == null) {
    return;
  }

  handlers.set("tools/list", async (request, extra) => {
    const result = await original(request, extra);

    for (const tool of result.tools) {
      trimListedInputSchema(tool.inputSchema);
    }

    return result;
  });
}

/**
 * Whether ppal-live-api is offered at all. It is opt-in (device Setup tab), and
 * small-model mode drops it because its schema is too large for small models.
 * MCP and REST both gate on this.
 *
 * @param liveApiEnabled - The Direct Live API opt-in
 * @param smallModelMode - Whether small-model mode is on
 * @returns True when the tool is offered
 */
export function isLiveApiToolActive(
  liveApiEnabled: boolean,
  smallModelMode: boolean,
): boolean {
  return liveApiEnabled && !smallModelMode;
}

/**
 * Validate the `tools` whitelist from a POST /config request: every name must
 * be a known tool (ppal-live-api only when the Live API tool is enabled) and
 * ppal-connect must be present (it is the required entry point). Lives here,
 * with the tool registry that owns TOOL_NAMES, rather than in the route handler.
 *
 * @param tools - The tools value from the request body
 * @param liveApiEnabled - Whether ppal-live-api is an accepted tool name
 * @returns An error response body when invalid, or null when valid
 */
export function validateTools(
  tools: unknown,
  liveApiEnabled: boolean,
): { error: string; validToolNames: string[] } | null {
  const validToolNames = getValidToolNames(liveApiEnabled);
  const validToolSet = new Set<string>(validToolNames);

  if (!Array.isArray(tools)) {
    return { error: "tools must be an array of tool names", validToolNames };
  }

  if (tools.some((name) => typeof name !== "string")) {
    return { error: "tools must be an array of tool names", validToolNames };
  }

  const list = tools as string[];
  const invalid = list.filter((name) => !validToolSet.has(name));

  if (invalid.length > 0) {
    return {
      error: `Invalid tool name(s): ${invalid.join(", ")}`,
      validToolNames,
    };
  }

  if (!list.includes("ppal-connect")) {
    return {
      error:
        "ppal-connect must be included in tools (it is the required entry point)",
      validToolNames,
    };
  }

  return null;
}

/**
 * The list of valid tool names, including ppal-live-api when enabled.
 *
 * @param liveApiEnabled - Whether ppal-live-api is an accepted tool name
 * @returns The valid tool names
 */
function getValidToolNames(liveApiEnabled: boolean): string[] {
  return [
    ...TOOL_NAMES,
    ...(liveApiEnabled ? [toolDefLiveApi.toolName] : []),
    ...(isGenUiEnabled() ? [GEN_UI_TOOL_ID] : []),
  ];
}
