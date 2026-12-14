// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import express, { type Request, type Response, type Express } from "express";
import Max from "max-api";
import chatUiHtml from "virtual:chat-ui-html";
import { errorMessage } from "#src/shared/error-message.ts";
import { GEN_UI_TOOL_ID, isGenUiEnabled } from "#src/shared/gen-ui-types.ts";
import { textEditParamToString } from "#src/shared/max/max-atoms.ts";
import {
  DEFAULT_NOTATION,
  isNotation,
  type Notation,
} from "#src/shared/notation.ts";
import { type ProducerPalConfig, VERSION } from "#src/shared/config.ts";
import {
  manageToolOffered,
  playbackToolOffered,
  withLiveApiTool,
} from "#src/shared/tool-groups.ts";
import { toolDefLiveApi } from "#src/tools/advanced/live-api.def.ts";
import { TOOL_NAMES, createMcpServer } from "./create-mcp-server.ts";
import { type WrappedCallLiveApi } from "./helpers/connect/connect-append.ts";
import { enrichConnect } from "./helpers/connect/enrich-connect.ts";
import {
  internalError,
  rejectStatelessMcpMethods,
  serveStatelessMcp,
} from "./helpers/http/stateless-mcp.ts";
import { startLiveWatcher } from "./rpc/gen-ui/live-watcher.ts";
import { connectWidgetsToSet } from "./rpc/gen-ui/set-storage.ts";
import { withGenUi } from "./rpc/gen-ui/with-gen-ui.ts";
import { corsMiddleware } from "./helpers/http/browser/cors-middleware.ts";
import { errorHandlerMiddleware } from "./helpers/http/error-handler-middleware.ts";
import {
  parseConfigBody,
  type ConfigBody,
} from "./helpers/http/config/config-body.ts";
import {
  emitConfigOutlets,
  type ConfigOutlet,
} from "./helpers/http/config/config-outlets.ts";
import { rebindingGuard } from "./helpers/http/browser/rebinding-guard.ts";
import { requestBody } from "./helpers/http/request-body.ts";
import { rejectCrossOriginWrite } from "./helpers/http/browser/request-origin.ts";
import {
  resolveRequestProfile,
  type RequestProfile,
} from "./helpers/http/request-profile.ts";
import { applyConfigTestSwitches } from "./helpers/http/config/config-test-switches.ts";
import { rejectNonLocalTestSwitches } from "./helpers/http/test-switch-guard.ts";
import { getUpdate } from "./helpers/http/update-check.ts";
import { dismissUpdate } from "./helpers/http/update-dismissal.ts";
import { registerProjectContextBackupNodeRoutes } from "./helpers/project-context-backup/project-context-backup-node-routes.ts";
import { type RequestOverrides } from "./helpers/request-overrides/request-overrides.ts";
import { withDefaultOverrides } from "./helpers/request-overrides/default-overrides.ts";
import { callLiveApi } from "./max-api-adapter.ts";
import { nodeError, nodeInfo } from "./node-for-max-logger.ts";
import { registerCustomSkillsCollectionRoutes } from "./routes/custom-skills-collection-route.ts";
import { registerGlobalContextRoutes } from "./routes/config/global-context-route.ts";
import { registerGlobalSettingsRoutes } from "./routes/config/global-settings-route.ts";
import { registerNetworkAccessRoutes } from "./routes/config/network-access-route.ts";
import { registerLocalAiRelayRoute } from "./helpers/http/browser/local-ai-relay-route.ts";
import { registerLocalModelProxyRoute } from "./helpers/http/browser/local-model-proxy-route.ts";
import { registerMemoryCollectionRoutes } from "./routes/memory-collection-route.ts";
import { registerDeviceInstallRoutes } from "./routes/device-install-route.ts";
import { registerGenUiRoutes } from "./rpc/gen-ui/gen-ui-routes.ts";
import { deviceSourcePath } from "./rpc/device-install/device-source.ts";
import { askHostDevice } from "./rpc/device-install/host-device.ts";
import { linkCheck } from "./rpc/link-check/link-check.ts";
import { registerRemoteScriptSetupRoutes } from "./routes/remote-script-setup-route.ts";
import { registerRestApiRoutes } from "./routes/rest-api-routes.ts";
import { registerSkillOverridesRoutes } from "./routes/skill-overrides-route.ts";
import { registerSkillsPreviewRoute } from "./routes/skills-preview-route.ts";
import { registerSubagentBriefingRoute } from "./routes/subagent-briefing-route.ts";
import { registerSystemPromptRoutes } from "./routes/config/system-prompt-route.ts";
import { registerGeminiVoiceTokenRoute } from "./routes/voice/gemini-voice-token-route.ts";
import { registerVoiceTokenRoute } from "./routes/voice/voice-token-route.ts";

// ENABLE_LIVE_API=true forces the Live API tool on for dev builds
// (npm run dev:debug / build:debug). When set, the device Setup-tab toggle
// cannot disable it — the Max handler at "liveApiEnabled" ignores
// device-side `false` updates and re-emits the forced value.
//
// Asymmetry: POST /config remains authoritative in both directions even
// when the env var is set. This is intentional so e2e tests can exercise
// the disabled-state code paths without rebuilding. Production deployments
// don't set ENABLE_LIVE_API, so the asymmetry is dev-only.
const liveApiForcedOn = process.env.ENABLE_LIVE_API === "true";

const config: ProducerPalConfig & { notation: Notation } = {
  projectContext: "",
  smallModelMode: false,
  notation: DEFAULT_NOTATION,
  jsonOutput: false,
  liveApiEnabled: liveApiForcedOn,
  liveApiForcedOn,
  ...(liveApiForcedOn && { remoteScriptEnabled: true }),
  tools: [
    ...TOOL_NAMES,
    ...(liveApiForcedOn ? [toolDefLiveApi.toolName] : []),
    // Experimental, build-flagged (ENABLE_GEN_UI). Absent from release builds.
    ...(isGenUiEnabled() ? [GEN_UI_TOOL_ID] : []),
  ],
};

Max.addHandler("smallModelMode", (enabled: unknown) => {
  config.smallModelMode = Boolean(enabled);
});

Max.addHandler("notation", (value: unknown) => {
  // Ignore unrecognized values so a stray device message can't wedge the
  // setting into an invalid state — keep the current notation instead.
  if (isNotation(value)) {
    config.notation = value;
  }
});

Max.addHandler("projectContext", (content: unknown) => {
  const value = textEditParamToString(content);

  config.projectContext = value;
});

// The V8 side calls projectContext.sync on tool calls to back the project
// context up to a sidecar beside the Live Set (surviving device upgrades). A
// restore updates our mirror directly so a restore during ppal-connect shows up
// in that response's injected project-context block — the Max round-trip that
// re-persists the param can't be relied on to land in time.
registerProjectContextBackupNodeRoutes({
  setProjectContext: (value: string) => {
    config.projectContext = value;
  },
});

// The device's update notice has a × button. The patch sends this; the setting
// itself is Node-side only.
Max.addHandler("dismissUpdate", () => {
  void dismissUpdate();
});

Max.addHandler("compactOutput", (enabled: unknown) => {
  config.jsonOutput = !enabled;
});

Max.addHandler("liveApiEnabled", (enabled: unknown) => {
  const next = Boolean(enabled);

  if (liveApiForcedOn && !next) {
    // Env var forces this on — re-emit the current value so the device
    // toggle UI snaps back to its forced state.
    void Max.outlet("config", "liveApiEnabled", config.liveApiEnabled);

    return;
  }

  applyLiveApiEnabled(next);
});

/**
 * Apply a liveApiEnabled change to runtime config and the tools whitelist.
 * Keeps config.tools symmetric with config.liveApiEnabled so the tool name
 * never lingers in the whitelist while the flag is off (which would silently
 * drop on a later validateTools call).
 *
 * @param next - The new value of liveApiEnabled
 */
function applyLiveApiEnabled(next: boolean): void {
  config.liveApiEnabled = next;
  config.tools = withLiveApiTool(config.tools, next);
}

/**
 * Enrich ppal-connect Node-side with the skills, context, memory, and next-step
 * blocks (see enrich-connect.ts for the block order and why it matters).
 * config.projectContext is the per-Live Set context blob. smallModelMode, the
 * toolset, and notation arrive through getters (not config directly) so a
 * request can supply its own per-request values — the same values that shrink
 * its tool schemas and its registered tools. POST /mcp and the REST tool
 * endpoints both override them, off the same headers.
 *
 * Notation is also pushed down as a request override (withDefaultOverrides), so
 * the notation the skills teach is the one V8 actually parses and formats notes
 * in. It wraps the inner call, inside the connect-enrichment chain.
 *
 * @param getSmallModelMode - Reads the small-model mode for this wrapper's calls
 * @param getTools - Reads the toolset skills fragments are gated on
 * @param getNotation - Reads the notation for this wrapper's calls
 * @param getCompactOutput - Reads the output format, or undefined to leave the
 *   device's own setting alone
 * @param getPortalVersion - Reads the portal's version when the request came
 *   through one, so ppal-connect can flag a version mismatch
 * @param getCodexCodeMode - Reads whether this is a Codex code-mode call
 * @param getPagedConnect - Reads whether the caller needs the result in parts
 * @returns A callLiveApi whose ppal-connect results carry every block
 */
function buildEnrichedCall(
  getSmallModelMode: () => boolean,
  getTools: () => readonly string[],
  getNotation: () => Notation,
  getCompactOutput: () => boolean | undefined = () => undefined,
  getPortalVersion: () => string | undefined = () => undefined,
  getCodexCodeMode: () => boolean = () => false,
  getPagedConnect: () => boolean = () => false,
): WrappedCallLiveApi {
  const enriched = enrichConnect(
    withDefaultOverrides(callLiveApi, () => {
      const overrides: RequestOverrides = {
        notation: getNotation(),
        manageAvailable: manageToolOffered(getSmallModelMode(), getTools()),
        playbackAvailable: playbackToolOffered(getTools()),
      };
      const compactOutput = getCompactOutput();

      // Only when a header asked: an absent one must leave V8 on its own
      // global rather than pin it to Node's mirror of the device setting.
      if (compactOutput !== undefined) {
        overrides.compactOutput = compactOutput;
      }

      return overrides;
    }),
    () => ({
      notation: getNotation(),
      smallModelMode: getSmallModelMode(),
      projectContext: config.projectContext,
      tools: getTools(),
      portalVersion: getPortalVersion(),
      codexCodeMode: getCodexCodeMode(),
      pagedConnect: getPagedConnect(),
    }),
  );

  // Outermost: serves ppal-ui itself and announces finished writes to the UI.
  return isGenUiEnabled() ? withGenUi(enriched) : enriched;
}

/**
 * Build the enriched call for one REST request from that request's profile —
 * the same per-request values POST /mcp resolves, off the same headers. The
 * output format is left out: REST already has `?format=`, which the route
 * passes as an explicit override on each call.
 *
 * @param profile - The resolved settings for this request
 * @returns A callLiveApi for this one request
 */
function buildRestCall(profile: RequestProfile): WrappedCallLiveApi {
  return buildEnrichedCall(
    () => profile.smallModelMode,
    () => profile.tools,
    () => profile.notation,
  );
}

// Short: a person is waiting on the request.
const STATUS_LINK_CHECK_MS = 3000;

/**
 * Mark a response as never-cache. Used for the UI bundle and config so the
 * browser can't serve a stale build/config across device rebuilds or updates.
 * @param res - Express response
 */
function setNoStore(res: Response): void {
  res.set("Cache-Control", "no-store");
}

/**
 * Creates and configures an Express application for the MCP server
 *
 * @returns Configured Express app
 */
export function createExpressApp(): Express {
  const app = express();

  // First, so every route, CORS preflight and 404 is covered: on a Host a
  // website could rebind to this computer, only non-browser /mcp gets through.
  app.use(rebindingGuard);

  // Localhost-only CORS by default; ENABLE_REMOTE_CORS widens it (see the
  // middleware for the reasoning).
  app.use(corsMiddleware);

  // Before the JSON parser below: they stream the request body through
  // themselves, and a long chat history can pass the parser's 2 MB limit.
  registerLocalModelProxyRoute(app);
  registerLocalAiRelayRoute(app);

  // Tool arguments with large MIDI note arrays or bar|beat transforms can
  // exceed Express's 100 KB default.
  app.use(express.json({ limit: "2mb" }));

  // No Origin gate here, unlike POST /config: the chat UI posts /mcp from its
  // own origin, which over a LAN or tunnel isn't localhost (192.168.x:PORT,
  // *.trycloudflare.com). Tunnels pass the public hostname as Host. Remote
  // access is unauthenticated by design (docs/installation/remote-access.md),
  // so a web page POSTing to http://localhost:PORT/mcp is accepted too.
  // On a rebindable Host, rebindingGuard refuses browsers here.
  app.post("/mcp", async (req: Request, res: Response): Promise<void> => {
    try {
      const method =
        (req.body as { method?: string } | undefined)?.method ?? "unknown";

      nodeInfo(`MCP request: ${method}`);

      // The caller's own profile, off the per-request headers: the
      // built-in chat and each subagent worker send their own values, so one
      // caller's never reach the concurrently-running main session (a POST
      // /config would). Absent ⇒ the globals, so external MCP clients are
      // unaffected. See resolveRequestProfile for what each one drives.
      //
      // The output format arrives as a header rather than the REST endpoints'
      // ?format= — query params on /mcp are not something MCP clients do. Still
      // no per-request timeout: that exists for slow machines, which is a
      // device-wide fact, not a per-call one.
      const profile = resolveRequestProfile(req, config);

      const server = createMcpServer(
        buildEnrichedCall(
          () => profile.smallModelMode,
          () => profile.tools,
          () => profile.notation,
          () => profile.compactOutput,
          () => profile.portalVersion,
          () => profile.codexCodeMode,
          () => profile.pagedConnect,
        ),
        {
          smallModelMode: profile.smallModelMode,
          notation: profile.notation,
          liveApiEnabled: profile.liveApiEnabled,
          tools: profile.tools,
        },
      );

      await serveStatelessMcp(server, req, res, req.body);
    } catch (error) {
      nodeError(`Error handling MCP request: ${String(error)}`);
      // Echoed to the caller below: it's the only signal an MCP client gets
      // when this route breaks. That's only safe because nothing on this path
      // touches the filesystem or user data today (mirrors the `expose` note
      // in error-handler-middleware.ts) — never let a message here carry a
      // path or user content.
      res.status(500).json(internalError(errorMessage(error)));
    }
  });

  // Stateless server doesn't support SSE streams or sessions: GET and DELETE
  // get a 405.
  rejectStatelessMcpMethods(app);

  // Serve the chat UI (inlined for frozen .amxd builds).
  // The same bundle handles both /chat and /context — main.tsx reads
  // location.pathname to decide which view to render.
  app.get(["/chat", "/context"], (_req: Request, res: Response): void => {
    // Never cache the UI bundle. It's a single file served from localhost, so
    // caching saves nothing, but a stale cached build persists across device
    // rebuilds/updates — which silently reintroduces already-fixed bugs.
    setNoStore(res);
    res.type("html").send(chatUiHtml);
  });

  // Root redirects to /chat for direct browser visits.
  app.get("/", (_req: Request, res: Response): void => {
    // Match the UI bundle's no-store stance: a cached 302 would survive a
    // device rebuild/update, freezing the redirect target if it ever moves.
    setNoStore(res);
    res.redirect("/chat");
  });

  // /voice is an alias that serves the same single-page bundle as /chat. The
  // app picks chat vs. voice from the saved model (App.tsx), not the URL path,
  // so this just lets users open/bookmark /voice.
  app.get("/voice", (_req: Request, res: Response): void => {
    // See /chat handler: never cache the UI bundle.
    setNoStore(res);
    res.type("html").send(chatUiHtml);
  });

  // Config endpoints for device UI settings
  app.get("/config", (_req: Request, res: Response): void => {
    // Memory edits in the device or via AI need to surface on the next
    // browser fetch — never serve a cached snapshot.
    setNoStore(res);
    res.json(config);
  });

  app.post("/config", handleConfigUpdate);

  // The chat UI's update badge. It reads this instead of GitHub directly:
  // GitHub's unauthenticated limit is per IP, and the UI remounts every time the
  // window is opened. Served from the one check made at startup (update-check.ts),
  // so this route never reaches the network.
  app.get("/update", (_req: Request, res: Response): void => {
    setNoStore(res);
    void getUpdate().then((update) => res.json(update));
  });

  // For support: one request that says whether this server can reach the
  // device, and which process it is. The portal's update reads `device` to
  // swap this device by its path.
  app.get("/status", (_req: Request, res: Response): void => {
    setNoStore(res);
    void Promise.all([
      linkCheck(STATUS_LINK_CHECK_MS),
      askHostDevice(STATUS_LINK_CHECK_MS),
    ]).then(([deviceAnswered, device]) =>
      res.json({
        version: VERSION,
        pid: process.pid,
        startedAt: new Date(Date.now() - process.uptime() * 1000).toISOString(),
        deviceAnswered,
        deviceFile: deviceSourcePath(),
        device,
      }),
    );
  });

  registerRestApiRoutes(app, () => config, buildRestCall);

  if (isGenUiEnabled()) {
    registerGenUiRoutes(app);
    connectWidgetsToSet();
    startLiveWatcher();
  }

  registerGlobalContextRoutes(app);
  registerGlobalSettingsRoutes(app);
  registerNetworkAccessRoutes(app);
  registerMemoryCollectionRoutes(app);
  registerCustomSkillsCollectionRoutes(app);
  registerSystemPromptRoutes(app);
  registerSkillOverridesRoutes(app);
  registerSkillsPreviewRoute(app, () => config.tools);
  registerRemoteScriptSetupRoutes(app);
  registerDeviceInstallRoutes(app);
  // Raw callLiveApi, not the enriched one: the briefing composes its own blocks
  // in worker order and must not inherit the user-facing connect enrichment.
  registerSubagentBriefingRoute(app, () => config, callLiveApi);

  registerVoiceTokenRoute(app);
  registerGeminiVoiceTokenRoute(app);

  // Registered last so it sees anything the routes above didn't answer.
  app.use(errorHandlerMiddleware);

  return app;
}

/**
 * Handle POST /config requests to update device UI settings
 *
 * @param req - Express request
 * @param res - Express response
 */
async function handleConfigUpdate(req: Request, res: Response): Promise<void> {
  // Block cross-origin writes even when dev CORS is permissive. Same-origin
  // fetches and non-browser clients (curl, scripts/ppal-client) omit Origin.
  // This localhost gate is deliberately NOT applied to /mcp or /api/tools (see
  // the /mcp handler): config writes are device-settings changes made from the
  // local machine, so gating them to localhost is acceptable, whereas the tool
  // endpoints must stay reachable from the LAN/tunnel chat's non-localhost
  // origin. Side effect: config writes from a LAN/tunnel browser are blocked —
  // an accepted limitation, not part of the remote-access feature's contract.
  if (
    rejectCrossOriginWrite(
      req,
      res,
      "cross-origin /config writes are not allowed",
    )
  ) {
    return;
  }

  // requestBody normalizes a missing/non-object body to {}, so a bodyless POST
  // /config is a benign no-op update instead of a TypeError → 500.
  const body = requestBody(req);

  // The remote script test switches are loopback-only (the Origin check above
  // lets Origin-less LAN and tunnel clients through). Refused before anything
  // is applied.
  if (rejectNonLocalTestSwitches(req, res, body)) {
    return;
  }

  // Check every field first: a bad one refuses the whole request (400), so
  // nothing is applied. A failure sending to the device comes after this and
  // is handled at the end.
  const parsed = parseConfigBody(body, config.liveApiEnabled);

  if (!parsed.ok) {
    res.status(400).json(parsed.error);

    return;
  }

  const before = { ...config };
  const outlets = applyConfigUpdate(parsed.value);

  // Send everything to V8, even if one send fails. A field that didn't get
  // through is rolled back in Node (and on the device), so GET /config still
  // matches the device.
  const { fields, unrestored } = await emitConfigOutlets(
    config,
    before,
    outlets,
  );

  if (fields.length > 0) {
    res.status(502).json({
      error:
        unrestored.length > 0
          ? "Some settings did not reach the device and were left unchanged in Node, but the device may hold a new value for the fields in `unrestored`. Retry them."
          : "Some settings did not reach the device and were left unchanged. Retry them.",
      fields,
      ...(unrestored.length > 0 && { unrestored }),
    });

    return;
  }

  res.json(config);
}

/**
 * Apply a validated POST /config body to Node's config and the test switches.
 *
 * @param incoming - The validated update
 * @returns The sends to the device, one per setting that changed
 */
function applyConfigUpdate(
  incoming: ConfigBody,
): Array<ConfigOutlet<typeof config>> {
  const outlets: Array<ConfigOutlet<typeof config>> = [];

  // Each device key is spelled out in its Max.outlet call (a test scans for
  // that) and again as deviceKey, which names it in errors.
  if (incoming.projectContext !== undefined) {
    config.projectContext = incoming.projectContext ?? "";
    outlets.push({
      field: "projectContext",
      configKey: "projectContext",
      deviceKey: "projectContext",
      send: () => Max.outlet("config", "projectContext", config.projectContext),
    });
  }

  if (incoming.smallModelMode !== undefined) {
    config.smallModelMode = incoming.smallModelMode;
    outlets.push({
      field: "smallModelMode",
      configKey: "smallModelMode",
      deviceKey: "smallModelMode",
      send: () => Max.outlet("config", "smallModelMode", config.smallModelMode),
    });
  }

  if (incoming.notation !== undefined) {
    config.notation = incoming.notation;
    outlets.push({
      field: "notation",
      configKey: "notation",
      deviceKey: "notation",
      send: () => Max.outlet("config", "notation", config.notation),
    });
  }

  if (incoming.jsonOutput !== undefined) {
    config.jsonOutput = incoming.jsonOutput;
    outlets.push({
      field: "jsonOutput",
      configKey: "jsonOutput",
      deviceKey: "compactOutput",
      send: () => Max.outlet("config", "compactOutput", !config.jsonOutput),
    });
  }

  if (incoming.liveApiEnabled !== undefined) {
    applyLiveApiEnabled(incoming.liveApiEnabled);

    // The whitelist is rebuilt either way, so it goes out with the flag.
    outlets.push(
      {
        field: "liveApiEnabled",
        configKey: "tools",
        deviceKey: "tools",
        send: () => Max.outlet("config", "tools", JSON.stringify(config.tools)),
      },
      {
        field: "liveApiEnabled",
        configKey: "liveApiEnabled",
        deviceKey: "liveApiEnabled",
        send: () =>
          Max.outlet("config", "liveApiEnabled", config.liveApiEnabled),
      },
    );
  }

  applyConfigTestSwitches(incoming, config);

  if (incoming.tools !== undefined) {
    config.tools = incoming.tools;
    outlets.push({
      field: "tools",
      configKey: "tools",
      deviceKey: "tools",
      send: () => Max.outlet("config", "tools", JSON.stringify(config.tools)),
    });
  }

  return outlets;
}
