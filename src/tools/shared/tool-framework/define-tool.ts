// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { type McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { type CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { z, type ZodType } from "zod";
import { type Notation } from "#src/shared/notation.ts";
import { hiddenParamWarnings } from "#src/tools/shared/tool-framework/hidden-param.ts";
import {
  type ModalDescription,
  resolveModalDescription,
} from "#src/tools/shared/tool-framework/modal-config.ts";
import { resolveToolSchema } from "#src/tools/shared/tool-framework/resolve-tool-schema.ts";
import {
  unexpectedArgKeys,
  unexpectedArgsWarning,
} from "#src/tools/shared/tool-framework/unexpected-args.ts";
import {
  optionalParams,
  unsetEmptyParams,
} from "#src/tools/shared/tool-framework/unset-empty-params.ts";
import { paramNamesSomething } from "#src/tools/shared/helpers/param-presence.ts";

// Re-export CallToolResult for use by callers
export type { CallToolResult };

export interface ToolAnnotations {
  readOnlyHint?: boolean;
  destructiveHint?: boolean;
}

export interface ToolOptions {
  title?: string;
  // A plain string, or a modal description with per-mode (notation / small-model)
  // overrides. See modal-config.ts.
  description: ModalDescription;
  annotations?: ToolAnnotations;
  // Published as the tool's MCP `_meta`, for client-specific hints.
  _meta?: Record<string, unknown>;
  // True: small-model mode leaves the tool out entirely (see isOfferedInMode).
  omitInSmallModel?: boolean;
  // For a tool that isn't read-only: whether a call with these args can change
  // the Set. Omitted means every call can. A call that can't skips the write
  // queue (write-queue.ts) and gets no undo step closed after it
  // (end-undo-step.ts).
  changesSet?: (args: Record<string, unknown>) => boolean;
  // Whether a call, once it has done its work, only waits for playback to stop.
  // It takes a turn in the write queue even if it leaves the Set alone, so calls
  // sent after it wait for its answer, except one that skipsHold.
  holdsQueue?: (args: Record<string, unknown>) => boolean;
  // Whether a call goes to V8 while a holdsQueue call has the turn, to end it.
  skipsHold?: (args: Record<string, unknown>) => boolean;
  // Whether a call starts playback. A skipsHold call sent after one waits for it.
  startsPlayback?: (args: Record<string, unknown>) => boolean;
  // Param descriptions/exclusions/enum-trims are co-located on each param via
  // param() (see modal-config.ts) — there is no separate override config.
  inputSchema: Record<string, ZodType>;
}

export interface McpOptions {
  smallModelMode?: boolean;
  notation?: Notation;
  /**
   * Whether ppal-read-clip offers `sample-audio` (off when omitted). False too
   * for a small model or when that tool is withheld, so no other tool points
   * at it.
   */
  sampleAudioEnabled?: boolean;
}

type CallLiveApiFunction = (
  name: string,
  data: Record<string, unknown>,
  options?: { signal?: AbortSignal },
) => Promise<object>;

export interface ToolDefFunction {
  (
    server: McpServer,
    callLiveApi: CallLiveApiFunction,
    mcpOptions?: McpOptions,
  ): void;
  toolName: string;
  toolOptions: ToolOptions;
}

/**
 * Whether a tool is offered in a mode. Small-model mode drops a tool that opts
 * out, from MCP and from REST alike.
 * @param toolDef - The tool's definition
 * @param smallModelMode - Whether small-model mode is on
 * @returns True when the tool is offered
 */
export function isOfferedInMode(
  toolDef: Pick<ToolDefFunction, "toolOptions">,
  smallModelMode: boolean,
): boolean {
  return !(smallModelMode && toolDef.toolOptions.omitInSmallModel === true);
}

/**
 * Defines an MCP tool with validation and modal (notation / small-model) support
 * @param name - Tool name
 * @param options - Tool configuration options
 * @returns Function that registers the tool with the MCP server
 */
export function defineTool(
  name: string,
  options: ToolOptions,
): ToolDefFunction {
  const fn = (
    server: McpServer,
    callLiveApi: CallLiveApiFunction,
    mcpOptions: McpOptions = {},
  ): void => {
    const { smallModelMode = false, notation, sampleAudioEnabled } = mcpOptions;
    const {
      inputSchema,
      description,
      omitInSmallModel: _omitInSmallModel,
      changesSet: _changesSet,
      holdsQueue: _holdsQueue,
      skipsHold: _skipsHold,
      startsPlayback: _startsPlayback,
      ...toolConfig
    } = options;

    if (!isOfferedInMode({ toolOptions: options }, smallModelMode)) {
      return;
    }

    // Hidden params still validate, but are not published — the model reads only
    // the canonical names while callers sending a retired or guessed one keep
    // working. See hidden-param.ts.
    const {
      validating: finalInputSchema,
      published: publishedSchema,
      hidden: hiddenParams,
      excludeEnumValues,
    } = resolveToolSchema(inputSchema, {
      notation,
      smallModelMode,
      sampleAudioEnabled,
    });

    const finalDescription = resolveModalDescription(description, {
      notation,
      smallModelMode,
      sampleAudioEnabled,
    });

    server.registerTool(
      name,
      {
        ...toolConfig,
        description: finalDescription,
        inputSchema: registeredInputSchema(publishedSchema),
      },
      async (args: Record<string, unknown>, extra): Promise<CallToolResult> => {
        // Detect unexpected arguments before stripping them. Hidden params are
        // expected here even though they were not published. Diffed against the
        // filtered schema, so a param this mode dropped is genuinely unexpected
        // — the REST route diffs against the full one instead, because it
        // validates against the full one. See rest-api-routes.ts.
        const extraKeys = unexpectedArgKeys(args, finalInputSchema);
        // Only count a hidden param the handler will actually honor — warning
        // "use X instead" for a blank or null value steers the caller over a
        // value that was never used.
        const usedHidden = Object.keys(hiddenParams).filter((key) =>
          paramNamesSomething(args[key]),
        );

        // Parse with strict schema (strips extra keys for callLiveApi). Args
        // sent as empty are dropped first, so a param the caller filled with
        // null reads as one they never sent.
        const validated = z
          .object(finalInputSchema)
          .parse(unsetEmptyParams(args, finalInputSchema));

        // Filter out excluded enum values as defense-in-depth (schema validation
        // is the primary gate; this catches hallucinated values). Populated only
        // when a mode trims a param's enum values.
        const finalArgs =
          Object.keys(excludeEnumValues).length > 0
            ? filterExcludedEnumValues(validated, excludeEnumValues)
            : validated;

        // The signal aborts when the client disconnects.
        const rawResult = (await callLiveApi(name, finalArgs, {
          signal: extra.signal,
        })) as CallToolResult & {
          errorCode?: unknown;
        };

        // Strip the internal `errorCode` discriminator (used by the REST route
        // to map timeouts to HTTP 504) so it never reaches the MCP SDK wire
        // result — the MCP/JSON-RPC contract is unchanged (errors ride as
        // isError in the result body).
        const { errorCode: _errorCode, ...result } = rawResult;

        // Append warning for extra keys so LLMs learn correct usage
        const extraWarning = unexpectedArgsWarning(extraKeys);

        if (extraWarning != null) {
          result.content.push({ type: "text", text: extraWarning });
        }

        // The value was honored; this only steers the caller to the real name.
        // Examples read the validated args, so an index sent as "3" reads as 3.
        for (const text of hiddenParamWarnings(
          usedHidden,
          hiddenParams,
          validated,
        )) {
          result.content.push({ type: "text", text });
        }

        return result;
      },
    );
  };

  fn.toolName = name;
  fn.toolOptions = options;

  return fn;
}

/**
 * The params object a tool registers with the MCP SDK, which `tools/list`
 * publishes. The SDK parses args against it before our handler runs, so a null
 * or blank would already be coerced (null to 0 or "null") by the time
 * unsetEmptyParams saw it. optionalParams applies the same rule here and leaves
 * the JSON Schema unchanged. loose() lets extra args reach our handler (the SDK
 * would strip them otherwise).
 * @param published - The resolved published params
 * @returns The object to register
 */
export function registeredInputSchema(
  published: Record<string, ZodType>,
): z.ZodObject {
  return z.object(optionalParams(published)).loose();
}

/**
 * Filter excluded enum values from validated args before sending to V8 layer
 * @param validated - Zod-validated args
 * @param excludeEnumValues - Map of param names to values to remove
 * @returns Args with excluded values filtered from array params
 */
export function filterExcludedEnumValues(
  validated: Record<string, unknown>,
  excludeEnumValues: Record<string, string[]>,
): Record<string, unknown> {
  const result = { ...validated };

  for (const [paramName, valuesToExclude] of Object.entries(
    excludeEnumValues,
  )) {
    const value = result[paramName];

    if (Array.isArray(value)) {
      result[paramName] = value.filter(
        (v: unknown) => !valuesToExclude.includes(v as string),
      );
    }
  }

  return result;
}
