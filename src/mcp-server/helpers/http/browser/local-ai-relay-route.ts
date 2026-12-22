// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { type Express, type Request, type Response } from "express";
import {
  LOCAL_AI_DEFAULT_URLS,
  LOCAL_AI_RELAY_PATH,
  LOCAL_MODEL_PROXY_ERROR_HEADER,
  type LocalAiServer,
} from "#src/shared/config.ts";
import {
  type ForwardOptions,
  forwardToModelServer,
  refuseProxyRequest,
} from "./model-server-forwarding.ts";
import { CHECKED_CALLS } from "./context-size-relay.ts";
import { isOwnPageOrigin } from "./request-origin.ts";

const CREATE_PATH = "/api/create";
// The OpenAI-style calls every server answers.
const OPENAI_PATHS = ["/v1/models", "/v1/chat/completions"];

// Only what the chat UI calls. Anything else (Ollama can delete and download
// models) stays out of reach of the network. Load, unload and create set a
// model's context size, and are checked first (context-size-relay.ts).
const RELAYED_PATHS: Record<LocalAiServer, readonly string[]> = {
  ollama: [...OPENAI_PATHS, "/api/tags", "/api/ps", "/api/show", CREATE_PATH],
  lmstudio: [
    ...OPENAI_PATHS,
    "/api/v1/models",
    "/api/v1/models/load",
    "/api/v1/models/unload",
  ],
  unsloth: OPENAI_PATHS,
};

// Calls that change the server, so a GET is refused.
const POST_ONLY_PATHS: ReadonlySet<string> = new Set([
  CREATE_PATH,
  "/api/v1/models/load",
  "/api/v1/models/unload",
]);

const SERVER_NAMES: Record<LocalAiServer, string> = {
  ollama: "Ollama",
  lmstudio: "Bionic / LM Studio",
  unsloth: "Unsloth",
};

export interface LocalAiRelayOptions {
  /** Where each server listens. Tests point these at fake servers. */
  targets?: Record<LocalAiServer, string>;
  /** How long a server may take to answer a checked call (create, load, unload). */
  answerTimeoutMs?: number;
}

/**
 * Register the local AI relay: `/local-ai/<server>/<path>` (ollama, lmstudio
 * or unsloth) forwards to that server's fixed address on this
 * computer, so the chat UI opened on a phone or another computer can use it.
 * The request never names the address, so the relay can't reach anything else
 * on the network. Mount it before the app's JSON body parser: it streams the
 * request body straight through.
 *
 * Anyone who can reach Producer Pal can use the local AI through it, like they
 * can already use Live. A browser's Origin must be this server's own, so other
 * websites can't.
 *
 * @param app - Express application
 * @param options - Target addresses and timeout
 */
export function registerLocalAiRelayRoute(
  app: Express,
  options: LocalAiRelayOptions = {},
): void {
  const targets = options.targets ?? LOCAL_AI_DEFAULT_URLS;

  app.use(LOCAL_AI_RELAY_PATH, (req: Request, res: Response): void => {
    // Readable by the page when it's served from another port (the dev server).
    res.setHeader(
      "Access-Control-Expose-Headers",
      LOCAL_MODEL_PROXY_ERROR_HEADER,
    );

    const route = parseRelayPath(req.path);

    if (route == null) {
      refuseProxyRequest(
        res,
        404,
        "The local AI relay only forwards the chat's calls to Ollama, " +
          "Bionic / LM Studio or Unsloth.",
      );

      return;
    }

    if (req.method !== "GET" && req.method !== "POST") {
      res.set("Allow", "GET, POST");
      refuseProxyRequest(
        res,
        405,
        "The local AI relay only supports GET and POST.",
      );

      return;
    }

    if (!isOwnPageOrigin(req)) {
      refuseProxyRequest(
        res,
        403,
        "The local AI relay only works from Producer Pal's own chat page.",
      );

      return;
    }

    if (POST_ONLY_PATHS.has(route.path) && req.method !== "POST") {
      res.set("Allow", "POST");
      refuseProxyRequest(res, 405, `${route.path} only takes POST.`);

      return;
    }

    const base = new URL(targets[route.server]);
    const forward: ForwardOptions = {
      serverName: `${SERVER_NAMES[route.server]} on the computer running Live (${base.host})`,
      answerTimeoutMs: options.answerTimeoutMs,
    };

    const checked = CHECKED_CALLS[route.server]?.[route.path];

    if (checked != null) {
      void checked(req, res, base, forward);

      return;
    }

    // Chat and the rest wait as long as the model needs, like the proxy.
    forwardToModelServer(req, res, new URL(route.path, base), {
      ...forward,
      answerTimeoutMs: "none",
    });
  });
}

/**
 * Split `/<server>/<path>` and check the path is one the chat UI calls.
 *
 * @param path - The request path below the relay prefix
 * @returns The server and its path, or null when it isn't relayed
 */
function parseRelayPath(
  path: string,
): { server: LocalAiServer; path: string } | null {
  const match = /^\/([^/]+)(\/.*)$/.exec(path);
  const server = match?.[1];
  const rest = match?.[2];

  // The allowlist's own strings, not the request's, so the URL built from
  // them carries nothing the caller wrote.
  const known = (Object.keys(RELAYED_PATHS) as LocalAiServer[]).find(
    (name) => name === server,
  );
  const allowed =
    known == null ? undefined : RELAYED_PATHS[known].find((p) => p === rest);

  return known == null || allowed == null
    ? null
    : { server: known, path: allowed };
}
