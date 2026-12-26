// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { type Express, type Request, type Response } from "express";
import { z, type ZodType } from "zod";
import { MAX_TIMEOUT_MS } from "#src/shared/config.ts";
import { errorMessage } from "#src/shared/error-message.ts";
import { WARNING_PREFIX } from "#src/shared/mcp-responses.ts";
import { type Notation } from "#src/shared/notation.ts";
import { toolDefLiveApi } from "#src/tools/advanced/live-api.def.ts";
import { toolDefUi } from "#src/tools/ui/ui.def.ts";
import { isGenUiEnabled } from "#src/shared/gen-ui-types.ts";
import {
  collectHiddenParams,
  hiddenParamWarnings,
} from "#src/tools/shared/tool-framework/hidden-param.ts";
import { resolveModalDescription } from "#src/tools/shared/tool-framework/modal-config.ts";
import { resolveToolSchema } from "#src/tools/shared/tool-framework/resolve-tool-schema.ts";
import {
  unexpectedArgKeys,
  unexpectedArgsWarning,
} from "#src/tools/shared/tool-framework/unexpected-args.ts";
import { unsetEmptyParams } from "#src/tools/shared/tool-framework/unset-empty-params.ts";
import { paramNamesSomething } from "#src/tools/shared/helpers/param-presence.ts";
import {
  isLiveApiToolActive,
  STANDARD_TOOL_DEFS,
  type CallLiveApiFunction,
} from "../create-mcp-server.ts";
import { rejectForeignOriginWrite } from "../helpers/http/browser/request-origin.ts";
import { requestBody } from "../helpers/http/request-body.ts";
import {
  resolveRequestProfile,
  type RequestProfile,
} from "../helpers/http/request-profile.ts";
import { toolTimeouts } from "../helpers/request-overrides/tool-timeouts.ts";
import {
  isOfferedInMode,
  registeredInputSchema,
  type ToolDefFunction,
} from "#src/tools/shared/tool-framework/define-tool.ts";
import { listedInputSchema } from "#src/tools/shared/schema/listed-input-schema.ts";
import { type McpResponse, type RequestOverrides } from "../max-api-adapter.ts";
import { nodeError } from "../node-for-max-logger.ts";

interface RestApiConfig {
  tools: string[];
  liveApiEnabled: boolean;
  sampleAudioEnabled: boolean;
  notation: Notation;
  smallModelMode: boolean;
}

/**
 * The tool defs available to one request. The raw Live API is opt-in — via the
 * device Setup tab, or per-request via LIVE_API_HEADER, and small-model mode
 * drops it (as MCP does); when off, it is fully absent (not in the catalog,
 * not callable). When on it flows through the same
 * tools whitelist as every other tool. Small-model mode also drops any tool
 * that opts out of it.
 *
 * @param profile - The resolved settings for this request
 * @returns The tool defs this request may see
 */
function activeToolDefs(profile: RequestProfile): ToolDefFunction[] {
  const standard = STANDARD_TOOL_DEFS.filter((td) =>
    isOfferedInMode(td, profile.smallModelMode),
  );

  const withLiveApi = isLiveApiToolActive(
    profile.liveApiEnabled,
    profile.smallModelMode,
  )
    ? [...standard, toolDefLiveApi]
    : standard;

  // Experimental, only in a build with ENABLE_GEN_UI.
  return isGenUiEnabled() ? [...withLiveApi, toolDefUi] : withLiveApi;
}

/**
 * Register REST API routes on the Express app
 *
 * Both endpoints resolve the same per-request headers POST /mcp reads (see
 * resolveRequestProfile) — the toolset, the notation, small-model mode, and the
 * Direct Live API opt-in — so a REST caller can run its own profile without a
 * POST /config changing every other connected client's. The output format is
 * the one exception: REST keeps its own `?format=` query param.
 *
 * @param app - Express application
 * @param getConfig - Returns current config (called per-request for live updates)
 * @param buildCallLiveApi - Builds the dispatcher for one request from that
 *   request's profile. A builder rather than a fixed function because the
 *   ppal-connect enrichment gates skills fragments on the toolset and keys the
 *   skills variant on notation and small-model mode, and because notation rides
 *   down to V8 as a request override.
 */
export function registerRestApiRoutes(
  app: Express,
  getConfig: () => RestApiConfig,
  buildCallLiveApi: (profile: RequestProfile) => CallLiveApiFunction,
): void {
  app.get("/api/tools", (req: Request, res: Response): void => {
    res.json({ tools: toolCatalog(resolveRequestProfile(req, getConfig())) });
  });

  // POST runs a tool, so it gets the same-origin gate (not the localhost-only
  // one used for POST /config): the chat UI reaches it from the page URL, which
  // over LAN/tunnel is a non-localhost origin. Without a gate any website could
  // send a no-cors POST with no body, and the tool would run with empty args.
  app.post(
    "/api/tools/:toolName",
    async (
      req: Request<{ toolName: string }>,
      res: Response,
    ): Promise<void> => {
      if (
        rejectForeignOriginWrite(
          req,
          res,
          "cross-site /api/tools calls are not allowed",
        )
      ) {
        return;
      }

      const { toolName } = req.params;
      const profile = resolveRequestProfile(req, getConfig());
      const enabledSet = new Set(profile.tools);

      const toolDef = activeToolDefs(profile).find(
        (td) => td.toolName === toolName,
      );

      if (!toolDef || !enabledSet.has(toolName)) {
        res
          .status(404)
          .json({ error: `Unknown or disabled tool: ${toolName}` });

        return;
      }

      const formatOverride = parseFormatQuery(req.query.format);

      if (formatOverride === "invalid") {
        res.status(400).json({
          error: "Invalid format query param. Use 'json' or 'compact'.",
        });

        return;
      }

      const timeoutOverride = parseTimeoutQuery(req.query.timeoutMs);

      if (timeoutOverride === "invalid") {
        res.status(400).json({
          error: `Invalid timeoutMs query param. Use a positive integer up to ${MAX_TIMEOUT_MS}.`,
        });

        return;
      }

      // Validate against the FULL schema, not the small-model-filtered one the
      // catalog advertises. Deliberately looser than MCP, which validates
      // against the filtered schema — don't "fix" the asymmetry. Filtering
      // drops params AND narrows enums, so matching MCP here would start
      // rejecting calls that work today whenever the device's small-model mode
      // is on: `ppal-read-clip` with `include: ["warp"]`, `ppal-context` with
      // `action: "delete"`, and so on. Every filtered value is one the tool
      // still handles; only the advertising shrinks.
      //
      // The one value refused here is one REST never offers: an audio block
      // has no place in a text answer. Resolving with no modes takes it out.
      const { validating: inputSchema } = resolveToolSchema(
        toolDef.toolOptions.inputSchema,
        {},
      );
      const body = requestBodyObject(req);

      if (body == null) {
        res.status(400).json({
          error: "Request body must be a JSON object of tool arguments.",
        });

        return;
      }

      // Diff the raw body against that same full schema, before Zod strips the
      // rest, so a typo'd optional param doesn't come back as a clean success
      // that changed nothing. MCP diffs against the filtered schema instead;
      // here that would call a real param unexpected whenever small-model mode
      // is on, for exactly the reason above.
      const unexpectedKeys = unexpectedArgKeys(body, inputSchema);
      const args = parseToolArgs(body, inputSchema);

      if ("error" in args) {
        res.status(400).json(args);

        return;
      }

      try {
        const overrides = {
          ...buildOverrides(formatOverride, timeoutOverride),
          signal: callerGoneSignal(res),
        };

        const mcpResponse = (await buildCallLiveApi(profile)(
          toolName,
          args.data,
          overrides,
        )) as McpResponse;

        // A tool-call timeout maps to a transport-level error: return HTTP 504
        // instead of a 200 carrying isError. Ordinary tool errors keep their
        // existing 200 + isError contract. The timeout is identified by the
        // structured `errorCode` discriminator set at the timeout origin, not
        // by matching the message text.
        if (mcpResponse.errorCode === "timeout") {
          res.status(504).json({
            error: mcpResponse.content.map((c) => c.text).join("\n"),
            errorCode: "timeout",
          });

          return;
        }

        // Same order define-tool.ts appends them in: what was ignored, then
        // what to send instead.
        const unexpectedWarning = unexpectedArgsWarning(unexpectedKeys);

        if (unexpectedWarning != null) {
          mcpResponse.content.push({ type: "text", text: unexpectedWarning });
        }

        appendDeprecationNotices(
          mcpResponse,
          toolDef.toolOptions.inputSchema,
          args.data,
        );

        res.json(unwrapMcpResponse(mcpResponse, formatOverride === "json"));
      } catch (error) {
        nodeError(`REST API error calling ${toolName}: ${String(error)}`);
        res.status(500).json({ error: "Internal server error" });
      }
    },
  );
}

type ToolArgs =
  | { data: Record<string, unknown> }
  | { error: string; details?: unknown[] };

/**
 * Normalize and validate one call's arguments.
 *
 * Both steps throw on input the caller controls: unsetEmptyParams refuses a
 * blank on a param with no blank value, and safeParse runs that same refusal a
 * level down, inside the nested shapes optionalParams builds. Catch both here.
 * Uncaught, they reach Express's default handler, which answers a JSON API
 * with an HTML page carrying a stack trace and the server's absolute paths.
 *
 * @param body - The posted arguments
 * @param inputSchema - The tool's params, keyed by name
 * @returns The validated arguments, or the JSON body to return with a 400
 */
function parseToolArgs(
  body: Record<string, unknown>,
  inputSchema: Record<string, ZodType>,
): ToolArgs {
  let parsed: z.ZodSafeParseResult<Record<string, unknown>>;

  try {
    parsed = z
      .object(inputSchema)
      .safeParse(unsetEmptyParams(body, inputSchema));
  } catch (error) {
    return { error: errorMessage(error) };
  }

  if (!parsed.success) {
    return { error: "Validation failed", details: parsed.error.issues };
  }

  return { data: parsed.data };
}

/**
 * The tool catalog GET /api/tools serves for one request.
 *
 * @param profile - The resolved settings for this request
 * @returns Each enabled tool's name, description and input schema
 */
function toolCatalog(profile: RequestProfile): object[] {
  const enabledSet = new Set(profile.tools);
  // Resolve descriptions and schemas against this request's notation and mode,
  // the same way define-tool.ts registers them for MCP. Without this the
  // catalog served bar|beat `notes` guidance while execution honored the
  // caller's notation, making a stark/midi-json client send input that fails
  // to parse.
  const context = {
    notation: profile.notation,
    smallModelMode: profile.smallModelMode,
  };

  return activeToolDefs(profile)
    .filter((td) => enabledSet.has(td.toolName))
    .map((td) => {
      // Same resolution define-tool.ts registers with, deprecation filter
      // included, so the REST catalog can't advertise a param MCP hides.
      const { published } = resolveToolSchema(
        td.toolOptions.inputSchema,
        context,
      );

      return {
        name: td.toolName,
        title: td.toolOptions.title,
        description: resolveModalDescription(
          td.toolOptions.description,
          context,
        ),
        annotations: td.toolOptions.annotations,
        // Converted exactly as MCP's tools/list, so the listings can't drift.
        inputSchema: listedInputSchema(registeredInputSchema(published)),
      };
    });
}

/**
 * The posted body as an argument list.
 *
 * requestBody() reads an array as no body at all, which every other route
 * wants. Here it is the bug: a call sent as `[{...}]` runs with no arguments,
 * so the tool answers by naming a param the caller did send, inside the
 * element the route discarded. Refuse it instead.
 *
 * @param req - Express request
 * @returns The arguments, or undefined when the body is not a JSON object
 */
function requestBodyObject(req: Request): Record<string, unknown> | undefined {
  return Array.isArray(req.body) ? undefined : requestBody(req);
}

/**
 * Steers a REST caller off a hidden param, the way define-tool.ts does for MCP.
 * The catalog no longer lists the param, so this notice is the only signal a
 * REST caller gets that it is retired or a fallback.
 * @param response - The tool's response, appended to in place
 * @param inputSchema - The tool's raw input schema
 * @param args - The validated arguments
 */
function appendDeprecationNotices(
  response: McpResponse,
  inputSchema: Record<string, ZodType>,
  args: Record<string, unknown>,
): void {
  const hidden = collectHiddenParams(inputSchema);
  // Same predicate define-tool.ts uses, so a value the handler never honored
  // doesn't earn a "use X instead" notice. A blank survives the schema on a
  // string-typed param, and != null would count it as sent.
  const usedKeys = Object.keys(hidden).filter((key) =>
    paramNamesSomething(args[key]),
  );

  for (const text of hiddenParamWarnings(usedKeys, hidden, args)) {
    response.content.push({ type: "text", text });
  }
}

/**
 * Parse the ?format query param into a normalized value.
 *
 * The REST API defaults to `json` when the param is omitted: this endpoint is
 * an HTTP integration surface, so structured JSON is the right default. The
 * compact JS-literal format (optimized for LLM context) is opt-in via
 * `?format=compact`.
 *
 * @param raw - Raw query value from Express
 * @returns "json" (the default when absent) | "compact" when valid,
 *   "invalid" when present but not recognized
 */
function parseFormatQuery(raw: unknown): "json" | "compact" | "invalid" {
  if (raw === undefined) {
    return "json";
  }

  if (raw === "json") {
    return "json";
  }

  if (raw === "compact") {
    return "compact";
  }

  return "invalid";
}

/**
 * Parse the ?timeoutMs query param into a normalized value.
 *
 * @param raw - Raw query value from Express
 * @returns Numeric ms when valid, undefined when absent, "invalid" when
 *   present but not a positive integer in (0, MAX_TIMEOUT_MS]
 */
function parseTimeoutQuery(raw: unknown): number | "invalid" | undefined {
  if (raw === undefined) {
    return undefined;
  }

  if (typeof raw !== "string") {
    return "invalid";
  }

  const n = Number(raw);

  if (!Number.isInteger(n) || n <= 0 || n > MAX_TIMEOUT_MS) {
    return "invalid";
  }

  return n;
}

/**
 * Build the RequestOverrides object from parsed query params.
 *
 * @param format - Result of parseFormatQuery (always resolved to a concrete
 *   format; the REST default is `json`)
 * @param timeoutMs - Result of parseTimeoutQuery; absent means the built-in
 *   timeout, since a REST caller has no MCP client's limit
 * @returns RequestOverrides with both set
 */
function buildOverrides(
  format: "json" | "compact",
  timeoutMs = toolTimeouts().builtInMs,
): RequestOverrides {
  return { compactOutput: format === "compact", timeoutMs };
}

/**
 * @param res - The REST response
 * @returns A signal that aborts if the client hangs up before the answer
 */
function callerGoneSignal(res: Response): AbortSignal {
  const controller = new AbortController();

  res.on("close", () => {
    if (!res.writableFinished) {
      controller.abort();
    }
  });

  return controller.signal;
}

interface UnwrappedResponse {
  result: unknown;
  isError: boolean;
  warnings?: string[];
  appended?: string[];
}

/**
 * Unwrap MCP response format into a plain REST response.
 *
 * Default mode (parseJson=false): joins all content text into one string,
 * preserving the legacy contract where warnings appear inline as
 * `WARNING: ...` lines after the data.
 *
 * JSON mode (parseJson=true, set by `?format=json`): parses the first
 * content item as JSON and exposes warnings as a separate string array.
 * Items past the first prefixed with `WARNING: ` become warnings; any other
 * extra items are Node-appended text blocks (the ppal-connect skills blob plus
 * the self-labeling project-context, global-context, and memory-index blocks
 * pushed by `withConnectAppend`) and are surfaced as an `appended` string array
 * rather than dropped. If the
 * first item is not valid JSON (a V8 contract regression), it falls back to
 * returning the raw text.
 *
 * @param mcpResponse - Response from callLiveApi
 * @param parseJson - True when the caller asked for `?format=json`
 * @returns Plain object with `result`, `isError`, and optional `warnings` /
 *   `appended`
 */
function unwrapMcpResponse(
  mcpResponse: McpResponse,
  parseJson: boolean,
): UnwrappedResponse {
  const isError = mcpResponse.isError ?? false;
  const items = mcpResponse.content.map((c) => c.text);

  if (!parseJson || isError) {
    return { result: items.join("\n"), isError };
  }

  // First content item is the tool result. Subsequent items prefixed with
  // `WARNING: ` are warnings emitted by the V8 layer; the remaining extra
  // items are Node-appended blocks (ppal-connect skills, project context,
  // global context, and memory index) and are surfaced under `appended` rather
  // than dropped.
  const [resultText = "", ...rest] = items;
  const warnings: string[] = [];
  const appended: string[] = [];

  for (const line of rest) {
    if (line.startsWith(WARNING_PREFIX)) {
      warnings.push(line.slice(WARNING_PREFIX.length));
    } else {
      appended.push(line);
    }
  }

  let result: unknown;

  try {
    result = JSON.parse(resultText);
  } catch {
    // V8 should always emit valid JSON when compactOutput is false, but be
    // defensive: surface the raw text instead of letting the route blackhole
    // into a generic 500.
    result = resultText;
  }

  const response: UnwrappedResponse = { result, isError: false };

  if (warnings.length > 0) {
    response.warnings = warnings;
  }

  if (appended.length > 0) {
    response.appended = appended;
  }

  return response;
}
