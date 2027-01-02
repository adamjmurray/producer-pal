// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { type Request } from "express";
import {
  BUILT_IN_CLIENT_HEADER,
  CLIENT_NAME_HEADER,
  DISABLED_TOOLS_HEADER,
  FORMAT_HEADER,
  isBooleanHeaderSet,
  LIVE_API_HEADER,
  LISTEN_HEADER,
  PORTAL_VERSION_HEADER,
  SAMPLE_AUDIO_HEADER,
  SMALL_MODEL_MODE_HEADER,
  resolveBuiltInClient,
  resolveCompactOutput,
  resolveEnabledTools,
  resolveLiveApiEnabled,
  resolvePortalVersion,
  resolveSampleAudioEnabled,
  resolveSmallModelMode,
} from "#src/shared/config.ts";
import {
  NOTATION_HEADER,
  resolveNotation,
  type Notation,
} from "#src/shared/notation.ts";
import { withLiveApiTool } from "#src/shared/tool-groups.ts";
import { isCodexCall } from "../connect/client-cuts/codex-call.ts";
import { isPagedConnectClient } from "../connect/client-cuts/paged-connect.ts";

/** The device globals a request falls back to for any header it omits. */
export interface RequestProfileDefaults {
  tools: readonly string[];
  notation: Notation;
  smallModelMode: boolean;
  liveApiEnabled: boolean;
  sampleAudioEnabled: boolean;
}

/** The per-request settings resolved for one request. */
export interface RequestProfile {
  tools: string[];
  notation: Notation;
  smallModelMode: boolean;
  liveApiEnabled: boolean;
  /** Whether ppal-read-clip offers `sample-audio`. REST ignores it. */
  sampleAudioEnabled: boolean;
  /** undefined ⇒ no header sent; leave the device's own format alone. */
  compactOutput: boolean | undefined;
  /** The portal's version when the request came through one, else undefined. */
  portalVersion: string | undefined;
  /** A tool call from Codex, which cuts the connect result. */
  codexCall: boolean;
  /** A client that needs the connect result in parts. */
  pagedConnect: boolean;
  /** One of our own MCP clients, which waits longer than most. */
  builtInClient: boolean;
}

/**
 * Resolve one caller's profile from the per-request headers, falling back to
 * the device globals for whichever are absent.
 *
 * Every HTTP surface that serves tools reads the profile through here — POST
 * /mcp, the REST tool endpoints, and GET /subagent-briefing — so the settings
 * cannot drift apart on which headers they honor. They did drift once: REST
 * shipped reading only the toolset header, which left an Agent Skill no way to
 * pick a notation except a device-wide POST /config that clobbered every other
 * connected client.
 *
 * The Direct Live API opt-in is resolved BEFORE the toolset subtraction, so a
 * request that enables the tool and then withholds it by name ends up without
 * it. Nothing here can grant a tool past DISABLED_TOOLS_HEADER.
 *
 * @param req - Express request
 * @param defaults - The device globals to fall back to
 * @returns The resolved settings for this request
 */
export function resolveRequestProfile(
  req: Request,
  defaults: RequestProfileDefaults,
): RequestProfile {
  const liveApiHeaderValue = req.get(LIVE_API_HEADER);
  const liveApiEnabled = resolveLiveApiEnabled(
    liveApiHeaderValue,
    defaults.liveApiEnabled,
  );

  // Only touch the toolset when the header explicitly set the flag — checking
  // whether it CHANGED the resolved value can't tell "absent, defaulted to
  // true" from "sent true, coinciding with an already-true default", and only
  // the first is safe to leave alone. An explicit POST /config whitelist can
  // omit ppal-live-api while the device flag stays on, and a request that
  // didn't ask must not hand it back.
  const baseTools = isBooleanHeaderSet(liveApiHeaderValue)
    ? withLiveApiTool(defaults.tools, liveApiEnabled)
    : defaults.tools;

  const smallModelMode = resolveSmallModelMode(
    req.get(SMALL_MODEL_MODE_HEADER),
    defaults.smallModelMode,
  );
  const listen =
    !smallModelMode &&
    req.get(LISTEN_HEADER) === "true" &&
    !req.path.startsWith("/api/");

  return {
    tools: resolveEnabledTools(
      req.get(DISABLED_TOOLS_HEADER),
      listen ? [...baseTools, "ppal-listen"] : baseTools,
    ),
    notation: resolveNotation(req.get(NOTATION_HEADER), defaults.notation),
    smallModelMode,
    liveApiEnabled,
    sampleAudioEnabled: resolveSampleAudioEnabled(
      req.get(SAMPLE_AUDIO_HEADER),
      defaults.sampleAudioEnabled,
    ),
    compactOutput: resolveCompactOutput(req.get(FORMAT_HEADER)),
    portalVersion: resolvePortalVersion(req.get(PORTAL_VERSION_HEADER)),
    codexCall: isCodexCall(req.body),
    pagedConnect: isPagedConnectClient(
      req.get("user-agent"),
      req.get(CLIENT_NAME_HEADER),
    ),
    builtInClient: resolveBuiltInClient(req.get(BUILT_IN_CLIENT_HEADER)),
  };
}
