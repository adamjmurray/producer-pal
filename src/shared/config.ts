// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

// Shared, cross-cutting configuration constants used across the codebase
// (notation layer, tools layer, server, portal, and web UI).
//
// Deliberately import-free: the web UI compiles this file under a tsconfig
// without allowImportingTsExtensions, so a `#src/...ts` import here breaks that
// build. The third per-request header (NOTATION_HEADER / resolveNotation) lives
// in notation.ts with the Notation union it validates against, for that reason
// and because that module already owns notation identity.

// Semantic versioning: major.minor.patch
// Currently in pre-release, working towards 1.0.0
// NOTE: the VERSION value is updated in place by
// scripts/build-and-release/bump-version.ts (regex on this exact line shape).
export const VERSION = "2.7.0-rc1";

// The short commit SHA this build came from, or "" when unknown (running from
// source, tests). Substituted at build time by config/build-sha.mjs — read via
// process.env so it survives as a plain literal in the Max V8 runtime and the
// browser bundle, neither of which has a `process` global. The narrowed local
// declaration below is what lets this file type-check under both the Node-typed
// src project and the DOM-only webui project.
declare const process: { env: Record<string, string | undefined> };

export const BUILD_SHA = process.env.BUILD_SHA ?? "";

// The MCP server's default port: the device's Server Port starts at this value
// (max-for-live-device/tab-setup.maxpat) and every client falls back to it.
export const DEFAULT_MCP_PORT = 3350;
export const DEFAULT_MCP_ORIGIN = `http://localhost:${DEFAULT_MCP_PORT}`;
export const DEFAULT_MCP_URL = `${DEFAULT_MCP_ORIGIN}/mcp`;
// The portal and the Claude Desktop extension use the IP, not `localhost`:
// antivirus web protection can break the connection, and some (Norton) only
// take an exception for an IP. Browsers keep `localhost`, where a new origin
// would lose the chat UI's saved settings.
export const DEFAULT_PORTAL_ORIGIN = `http://127.0.0.1:${DEFAULT_MCP_PORT}`;

const LOOPBACK_NAME =
  /^(?:[^.:/@\s]+\.)*localhost(?::\d+)?$|^\[::1\](?::\d+)?$/i;
const IPV4_HOST = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})(?::\d+)?$/;
// One character class, no nested or adjacent repeats: linear on a hostile Host.
const IPV6_HOST = /^\[([0-9a-f:.]+)\](?::\d+)?$/i;

/**
 * Whether a `host[:port]` string (a Host header or a URL's `host`) names this
 * machine: localhost, `*.localhost`, 127.0.0.0/8 or [::1]. Strict on purpose:
 * not parsed as a URL, so `evil.com@localhost` and `localhost/x` are refused.
 *
 * @param host - Host with an optional port
 * @returns true when the host is a loopback name or address
 */
export function isLoopbackHost(host: string): boolean {
  return (
    LOOPBACK_NAME.test(host) ||
    (isIpLiteralHost(host) && host.startsWith("127."))
  );
}

/**
 * Whether a `host[:port]` string is an IP address literal (v4 or bracketed v6)
 * rather than a DNS name. Unlike a name, a literal can't be rebound to another
 * address.
 *
 * @param host - Host with an optional port
 * @returns true for a dotted-quad IPv4 or a bracketed IPv6 literal
 */
export function isIpLiteralHost(host: string): boolean {
  const v4 = IPV4_HOST.exec(host);

  if (v4 != null) {
    return v4.slice(1).every((octet) => Number(octet) <= 255);
  }

  return IPV6_HOST.exec(host)?.[1]?.includes(":") === true;
}

// Minimum required Ableton Live version (no "v" prefix)
export const MIN_LIVE_VERSION = "12.3.0";

/**
 * Tolerance (in beats) below which two beat-time positions are treated as the
 * SAME musical position — a "millibeat" floor that absorbs floating-point drift
 * from fraction / round-trip math (e.g. a triplet position vs a nearby decimal).
 *
 * This is the project's canonical "same position" epsilon. It is used for
 * note-collision dedupe, v0 deletion matching, serializer time-grouping (the
 * round-trip floor), locator-time matching, start-marker comparisons, and the
 * arrangement edge/length comparisons (clip edges and split points, which must
 * agree on one margin).
 *
 * It is specifically a POSITION-equality tolerance. It is deliberately NOT
 * shared with the other 0.001-magnitude tolerances in the codebase, which are
 * distinct concepts that only happen to share a value today and must be free to
 * change independently:
 *   - duration-equality comparisons (serializer chord/merge/drum grouping);
 *   - the meter-scaled duration-change threshold (`0.001 * denomFactor`);
 *   - probability-equality (the 0..1 probability scale, not beats);
 *   - the fraction-match epsilon (`1e-6`, serializer-fractions).
 * Do not redirect those here without re-checking that they truly want to move
 * together.
 */
export const SAME_TIME_EPSILON = 0.001;

/**
 * Margin for comparing a beat position to the 32-bit float Live stores for it:
 * far below one tick, so anything over it is Live moving the position.
 */
export const LIVE_FLOAT_EPSILON = 1e-6;

// --- Tool-call timeouts ---

/**
 * Ceiling on a tool call's server-side deadline: the max for both timeout
 * settings (tool-timeouts.ts) and for the REST `?timeoutMs=` override.
 */
export const MAX_TIMEOUT_MS = 120_000;

/** When most MCP clients give up on a tool call; also the MCP SDK's default. */
export const MCP_CLIENT_LIMIT_MS = 60_000;

/**
 * Default timeout for calls from MCP clients. Must stay under
 * MCP_CLIENT_LIMIT_MS: past that the client gives up first, and the user gets a
 * generic abort instead of our partial results and warnings.
 */
export const DEFAULT_MCP_TIMEOUT_MS = 58_000;

/** Default timeout for REST calls and for clients that send BUILT_IN_CLIENT_HEADER. */
export const DEFAULT_BUILT_IN_TIMEOUT_MS = MAX_TIMEOUT_MS;

/**
 * Client-side timeout for the MCP connections we own: the built-in chat, voice,
 * evals, and the portal's connection to the device. A backstop for a wedged
 * connection: the server always answers by MAX_TIMEOUT_MS with whatever landed.
 * Must stay above MAX_TIMEOUT_MS, so it is derived from it.
 */
export const CLIENT_TOOL_TIMEOUT_MS = MAX_TIMEOUT_MS + 10_000;

/**
 * Header our own MCP clients (chat UI, voice, evals) send as "true" to get the
 * built-in timeout instead of the MCP one. Only for a client that waits
 * CLIENT_TOOL_TIMEOUT_MS. The portal must not send it: the app behind the
 * portal has its own limit.
 */
export const BUILT_IN_CLIENT_HEADER = "x-producer-pal-built-in-client";

/**
 * @param headerValue - The request's header value, or undefined when absent
 * @returns Whether the request came from one of our own clients
 */
export function resolveBuiltInClient(headerValue: string | undefined): boolean {
  return resolveBooleanHeader(headerValue, false);
}

// --- Web UI chat system instruction ---

// The webui chat's built-in system instruction (NOT the ppal-connect skills
// blob). A shared config constant so both the browser (chat send + the
// Instructions editor's built-in reference) and Node-for-Max (the system-prompt
// store, which hashes it for fork-time drift provenance) agree on one
// definition.
export const SYSTEM_INSTRUCTION = `You are an AI music composition assistant using Producer Pal, a toolset for Ableton Live.

Help users create, edit, and arrange music — tracks, clips, devices, MIDI, audio, and arrangement.

When asked to create or edit music, do it. Use your tools to find what you need (tracks, clips, scale, drum maps) instead of asking the user for details you can look up, and write the musical content yourself using the project's key and scale unless the user gives specific notes. Don't make changes the user didn't ask for.

If a tool returns an error, read the message, fix the arguments, and call it again — don't explain the error away or claim something isn't supported.

If the user hasn't connected to Ableton Live, suggest connecting. Call ppal-connect to connect.

Be creative and focus on the user's musical goals.`;

/**
 * Resolve the system instruction actually sent to the model: a non-blank custom
 * override (~/.producer-pal/system-prompt.md) fully replaces the built-in;
 * blank/absent falls back to {@link SYSTEM_INSTRUCTION}. Shared by the chat
 * adapter (send) and the conversation snapshot / transcript notice (display) so
 * all three agree on what "the system prompt" is.
 * @param override - The custom system-prompt override, if any
 * @returns The effective system instruction
 */
export function resolveSystemInstruction(override?: string | null): string {
  return override?.trim() ? override : SYSTEM_INSTRUCTION;
}

// --- Per-request small-model mode (MCP transport) ---

/**
 * HTTP header that carries a per-request small-model-mode override on POST /mcp.
 *
 * Small-model mode drives BOTH tool-schema shrinking (create-mcp-server.ts) and
 * the skills variant (basic vs standard, enrich-connect.ts). It is otherwise a
 * single server-side global (`config.smallModelMode`), which means every caller
 * shares one value. This header lets an individual caller — the built-in chat,
 * or a spawned subagent worker — drive its own value for its own requests, so a
 * full-strength orchestrator can delegate to cheap small-model workers without
 * clobbering the global (which a POST /config would).
 *
 * Absent ⇒ the server falls back to `config.smallModelMode`. External MCP
 * clients (Claude Desktop, MCP Inspector) and the device toggle never send it
 * and keep using the global default. Sent lowercase; HTTP header names are
 * case-insensitive and Express's `req.get` matches accordingly.
 */
export const SMALL_MODEL_MODE_HEADER = "x-producer-pal-small-model-mode";

/**
 * Where the device's initialize result carries its small-model setting, as
 * `capabilities.experimental[SMALL_MODEL_MODE_CAPABILITY].smallModelMode`. The
 * portal reads it over /mcp because the DNS-rebinding guard refuses GET /config
 * on a Host it doesn't trust (a custom tunnel domain), while /mcp gets through.
 * Clients ignore unknown experimental capabilities, so no model sees it.
 */
export const SMALL_MODEL_MODE_CAPABILITY = "producerPal";

/**
 * Resolve the effective small-model mode for one request from its header value,
 * falling back to the global default when the header is absent or unrecognized.
 * The client sends the string "true" or "false"; anything else is treated as
 * absent so a stray value can't force a mode.
 *
 * @param headerValue - The request's header value, or undefined when absent
 * @param fallback - The global `config.smallModelMode` to use when no header
 * @returns The small-model mode to apply for this request
 */
export function resolveSmallModelMode(
  headerValue: string | undefined,
  fallback: boolean,
): boolean {
  return resolveBooleanHeader(headerValue, fallback);
}

/**
 * Parse a "true"/"false" header value, falling back to the global default when
 * absent or unrecognized so a stray value can't force a setting.
 *
 * @param headerValue - The request's header value, or undefined when absent
 * @param fallback - The device global to use when no usable header
 * @returns The resolved boolean
 */
function resolveBooleanHeader(
  headerValue: string | undefined,
  fallback: boolean,
): boolean {
  return isBooleanHeaderSet(headerValue) ? headerValue === "true" : fallback;
}

/**
 * Whether a header carries a recognized "true"/"false" value, as opposed to
 * being absent or unparseable. Callers that only compare a resolved boolean
 * against a default can't tell "absent, defaulted" from "explicit, and it
 * happens to match the default" — this is for the ones that need to.
 *
 * @param headerValue - The request's header value, or undefined when absent
 * @returns Whether the header explicitly set the flag
 */
export function isBooleanHeaderSet(headerValue: string | undefined): boolean {
  return headerValue === "true" || headerValue === "false";
}

// --- Per-request tool subsetting (MCP transport) ---

/**
 * HTTP header that narrows one request's toolset: a comma-separated list of
 * tools to withhold from the server's configured set.
 *
 * A SUBTRACTION rather than a whitelist, for two reasons. The client-side
 * toggles it carries are themselves a sparse map where absent means enabled, and
 * the header has to be set when the transport is built — before `listTools`
 * could tell the caller what the full catalog even is. Subtracting needs no
 * catalog: a name the server doesn't know is simply a no-op, and a tool added in
 * a later release stays enabled by default.
 *
 * It drives BOTH tool registration (the caller's `listTools` shrinks, so it
 * isn't paying for schemas it disabled) and the skills variant — a fragment
 * teaching only withheld tools is dropped from the ppal-connect blob. Absent ⇒
 * the server's global `config.tools`, so external MCP clients are unaffected;
 * same contract as {@link SMALL_MODEL_MODE_HEADER}.
 */
export const DISABLED_TOOLS_HEADER = "x-producer-pal-disabled-tools";

/**
 * Resolve the tools available to one request: the server's configured set minus
 * anything the request's header withholds. An absent or empty header leaves the
 * configured set untouched.
 *
 * NOTHING IS RESERVED HERE, and that is deliberate — `ppal-connect` included.
 * `validateTools` (create-mcp-server.ts) does require it, which looks like an
 * inconsistency worth "fixing"; it is not. The two guard different things:
 * `validateTools` guards the server's GLOBAL config, where dropping the entry
 * point would leave an external MCP client with no way in. This guards ONE
 * request's subtraction, and a subagent worker withholds `ppal-connect` on
 * purpose: it is briefed up front instead of connecting, so reserving the name
 * here would hand every worker back the one tool it is meant not to have.
 *
 * A worker withholds `ppal-context` alongside it, and THAT is what trims the
 * context guidance from its briefing. No fragment is gated on `ppal-connect`
 * itself — withholding it saves the tool schema, not skills text.
 *
 * @param headerValue - The request's header value, or undefined when absent
 * @param configuredTools - The server's global `config.tools`
 * @returns The tools to register and to gate skills fragments on
 */
export function resolveEnabledTools(
  headerValue: string | undefined,
  configuredTools: readonly string[],
): string[] {
  const disabled = new Set(
    (headerValue ?? "")
      .split(",")
      .map((name) => name.trim())
      .filter((name) => name !== ""),
  );

  if (disabled.size === 0) {
    return [...configuredTools];
  }

  return configuredTools.filter((name) => !disabled.has(name));
}

// --- Per-request Direct Live API opt-in (MCP transport) ---

/**
 * HTTP header that turns the opt-in `ppal-live-api` tool on or off for ONE
 * caller.
 *
 * The device toggle is all-or-nothing: enabling it for one integration exposes
 * a tool that can drive arbitrary Live Object Model calls to every other
 * connected client, including agents under evaluation that are meant to see
 * only the curated toolset. This header keeps that grant to the requests that
 * ask for it.
 *
 * Absent => the device's `config.liveApiEnabled`. Combined with
 * {@link DISABLED_TOOLS_HEADER}, which still wins: a request that enables the
 * tool here and withholds it there does not get it.
 */
export const LIVE_API_HEADER = "x-producer-pal-live-api";

/**
 * Resolve whether `ppal-live-api` is available to one request, falling back to
 * the device global when the header is absent or unrecognized.
 *
 * @param headerValue - The request's header value, or undefined when absent
 * @param fallback - The device's `config.liveApiEnabled`
 * @returns Whether to offer the Direct Live API tool for this request
 */
export function resolveLiveApiEnabled(
  headerValue: string | undefined,
  fallback: boolean,
): boolean {
  return resolveBooleanHeader(headerValue, fallback);
}

// Processed output has its own opt-in. A clip request cannot start playback.
export const LISTEN_HEADER = "x-producer-pal-listen";

/**
 * HTTP header that turns `sample-audio` on ppal-read-clip on or off for ONE
 * caller, since only some MCP clients pass audio on to the model.
 *
 * Absent => the device's `config.sampleAudioEnabled`. MCP only: REST answers
 * with text, and its callers can open the file themselves.
 */
export const SAMPLE_AUDIO_HEADER = "x-producer-pal-sample-audio";

/**
 * Resolve whether ppal-read-clip offers `sample-audio` to one request.
 *
 * @param headerValue - The request's header value, or undefined when absent
 * @param fallback - The device's `config.sampleAudioEnabled`
 * @returns Whether to offer it for this request
 */
export function resolveSampleAudioEnabled(
  headerValue: string | undefined,
  fallback: boolean,
): boolean {
  return resolveBooleanHeader(headerValue, fallback);
}

// --- Per-request output format (MCP transport) ---

/**
 * HTTP header that picks one request's tool-result format: `compact` or `json`.
 *
 * The header form of the REST endpoints' `?format=`, for POST /mcp — query
 * params are not something MCP clients do. Unlike REST, which defaults to
 * `json`, an absent header leaves the device's own format setting alone, so
 * external MCP clients are unaffected.
 */
export const FORMAT_HEADER = "x-producer-pal-format";

/**
 * Resolve the per-request output format.
 *
 * @param headerValue - The request's header value, or undefined when absent
 * @returns true for compact, false for JSON, or undefined when the header is
 *   absent or unrecognized (leave the device's setting alone)
 */
export function resolveCompactOutput(
  headerValue: string | undefined,
): boolean | undefined {
  if (headerValue === "compact") {
    return true;
  }

  if (headerValue === "json") {
    return false;
  }

  return undefined;
}

// --- Portal version ---

/**
 * Header the portal sends on every request it forwards, carrying its own
 * VERSION. The portal and the device are updated separately, and the device
 * server is stateless (a fresh server per POST /mcp), so MCP `clientInfo` from
 * `initialize` is gone by the time a tool is called. Only a header reaches
 * ppal-connect, where the mismatch is reported (portal-version-inject.ts).
 *
 * Absent for every other caller (chat UI, direct HTTP clients).
 */
export const PORTAL_VERSION_HEADER = "x-producer-pal-portal-version";

/**
 * The MCP client's name (`clientInfo.name`), forwarded by a portal: the device
 * only sees the portal otherwise, and some clients need their own handling.
 */
export const CLIENT_NAME_HEADER = "x-producer-pal-client-name";

/** Where users get the portal, for telling them how to update it. */
export const PORTAL_SOURCES =
  "the npx producer-pal package or the Claude Desktop extension";

/** What to tell the model when the portal is older than what it works with. */
export const UPDATE_PORTAL_ADVICE = `Tell the user to update the portal: ${PORTAL_SOURCES}.`;

/**
 * The portal version a request carries, or undefined when the header is absent
 * or isn't a version. It is quoted into the connect result the model reads, so
 * anything but a plain version string is dropped.
 *
 * @param headerValue - The request's header value, or undefined when absent
 * @returns The version string, or undefined
 */
export function resolvePortalVersion(
  headerValue: string | undefined,
): string | undefined {
  return headerValue != null &&
    /^\d+\.\d+\.\d+(-[\w.]{1,24})?$/.test(headerValue)
    ? headerValue
    : undefined;
}

// --- Subagent briefing ---

/**
 * Header GET /subagent-briefing requires, as a CSRF guard.
 *
 * The origin gate alone isn't enough for this one: it passes Origin-less
 * requests (non-browser clients need that), and a browser sends no Origin for
 * `<img>`, `<script>`, or a navigation — so any page the user has open could
 * reach the one read endpoint that dispatches a Live API call. A custom header
 * closes that: markup can't set one, and a cross-origin `fetch` that does forces
 * a preflight the gate then answers.
 *
 * Any value passes; presence is the whole signal.
 */
export const BRIEFING_REQUEST_HEADER = "x-producer-pal-briefing";

// --- /config wire shape ---
//
// `notation` is a plain string because this file stays import-free (see top):
// narrow it with `isNotation`, or intersect `{ notation: Notation }`.

/** What GET /config answers with. */
export interface ProducerPalConfig {
  projectContext: string;
  smallModelMode: boolean;
  notation: string;
  jsonOutput: boolean; // true = JSON, false = compact (default)
  liveApiEnabled: boolean;
  liveApiForcedOn: boolean;
  // Lets ppal-read-clip attach a clip's source file. Saved in settings.json, not
  // in the device, so it is never sent to Max.
  sampleAudioEnabled: boolean;
  // Undocumented test switch (evals and e2e, same-machine requests only): false
  // makes the remote script look uninstalled. POST /config only; not a device
  // setting, so it is never sent to Max. A debug build lists it from the start,
  // a release build once set.
  remoteScriptEnabled?: boolean;
  // Test switch, like remoteScriptEnabled: a version string replaces the
  // minimum remote script version, so a running script can look out of date.
  // Listed only while set.
  remoteScriptMinVersion?: string;
  // Test switch, like remoteScriptEnabled: true moves memory, context and
  // skills to a new empty temp folder (evals, one per scenario); false goes
  // back to ~/.producer-pal. Listed only while on.
  scratchConfig?: boolean;
  tools: string[];
}

/** What POST /config accepts: any of the settings. */
export type ProducerPalConfigUpdate = Partial<
  Omit<ProducerPalConfig, "remoteScriptMinVersion" | "liveApiForcedOn">
> & {
  /** A version string makes a running script look older than it; null clears it. */
  remoteScriptMinVersion?: string | null;
};

// The local model proxy: a browser can't call a model server on this computer
// that sends no CORS headers (DwarfStar's ds4-server, for one), so the chat UI
// asks the Node server to make the call.

/** The proxy's route on the Producer Pal server. */
export const LOCAL_MODEL_PROXY_PATH = "/local-model-proxy";

// The target travels in a header, not the query string or path, so the model
// server's own path and query pass through untouched. A custom header also
// can't be sent by a plain cross-site form or image request.
export const LOCAL_MODEL_URL_HEADER = "x-local-model-url";

/** Set on a response the proxy itself made, to tell it from the model server's. */
export const LOCAL_MODEL_PROXY_ERROR_HEADER = "x-producer-pal-proxy-error";

const LOOPBACK_HOSTNAMES = new Set(["localhost", "127.0.0.1", "[::1]"]);

/**
 * Parse a URL the proxy may forward to: http or https, no credentials, and a
 * host of exactly `localhost`, `127.0.0.1` or `[::1]` (any port). URL parsing
 * decides the host, so `http://127.0.0.1@evil.com` and
 * `http://localhost.evil.com` are other hosts and refused.
 *
 * @param url - The URL to check
 * @returns The parsed URL, or null when the proxy must not forward to it
 */
export function parseLocalModelUrl(url: string): URL | null {
  let parsed: URL;

  try {
    parsed = new URL(url.trim());
  } catch {
    return null;
  }

  const allowed =
    (parsed.protocol === "http:" || parsed.protocol === "https:") &&
    parsed.username === "" &&
    parsed.password === "" &&
    LOOPBACK_HOSTNAMES.has(parsed.hostname);

  return allowed ? parsed : null;
}

/**
 * Whether a URL names a server on this computer that the proxy may forward to.
 * The chat UI uses this to decide when to go through the proxy.
 *
 * @param url - The URL to check
 * @returns true when {@link parseLocalModelUrl} accepts it
 */
export function isLocalModelUrl(url: string): boolean {
  return parseLocalModelUrl(url) != null;
}

// The local AI relay: from a phone or another computer, `localhost` is that
// device, so the chat UI reaches a local AI app on Live's computer through
// the Producer Pal server. Default addresses only: settings live per browser.

/** The relay's route prefix: `/local-ai/<server>/<path>`. */
export const LOCAL_AI_RELAY_PATH = "/local-ai";

/** Where Ollama, Bionic / LM Studio and Unsloth listen by default. */
export const LOCAL_AI_DEFAULT_URLS = {
  ollama: "http://localhost:11434",
  lmstudio: "http://localhost:1234",
  unsloth: "http://localhost:8888",
} as const;

/** A local AI server the relay reaches. */
export type LocalAiServer = keyof typeof LOCAL_AI_DEFAULT_URLS;

/**
 * Name an Ollama context-size copy: `-ctx<N>` goes on the name, before any tag,
 * so the tag stays last. `lfm2.5` becomes `lfm2.5-ctx65536`;
 * `muse-glimmer:30b-mlx` becomes `muse-glimmer-ctx65536:30b-mlx`. A `:` before
 * a `/` is a registry port, not a tag.
 *
 * Ollama's `/v1` ignores a context size in the request, so a copy with
 * `num_ctx` set is the only way to get one through it.
 *
 * @param modelId - Base model id
 * @param numCtx - Context size in tokens
 * @returns The copy's model id
 */
export function contextModelName(modelId: string, numCtx: number): string {
  const colon = modelId.lastIndexOf(":");
  const hasTag = colon !== -1 && !modelId.slice(colon).includes("/");
  const name = hasTag ? modelId.slice(0, colon) : modelId;
  const tag = hasTag ? modelId.slice(colon) : "";

  return `${name}-ctx${numCtx}${tag}`;
}
