// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// The calls that set a local model's context size. Each is checked against
// what the server holds before it is forwarded, and what goes upstream is
// rebuilt from the checked fields. Ollama's create downloads `from` when it
// isn't installed, and LM Studio's load starts any model it lists, so neither
// may pass as sent.

import { type Request, type Response } from "express";
import {
  browserGoneSignal,
  type ForwardOptions,
  forwardToModelServer,
  refuseProxyRequest,
} from "./model-server-forwarding.ts";
import {
  parseLmStudioLoad,
  parseLmStudioUnload,
  refuseLmStudioLoad,
} from "./lm-studio-call-check.ts";
import {
  isInstalled,
  MAX_UNKNOWN_CONTEXT,
  ollamaCreateBody,
  parseOllamaCreate,
  showMaxContext,
} from "./ollama-create-check.ts";

export type CheckedCall = (
  req: Request,
  res: Response,
  base: URL,
  forward: ForwardOptions,
) => Promise<void>;

// These requests are a few hundred bytes.
const MAX_BODY_BYTES = 4096;
const LOOKUP_TIMEOUT_MS = 10_000;

/** The checked calls, by server and path. */
export const CHECKED_CALLS: Record<string, Record<string, CheckedCall>> = {
  ollama: { "/api/create": forwardCheckedCreate },
  lmstudio: {
    "/api/v1/models/load": forwardCheckedLoad,
    "/api/v1/models/unload": forwardCheckedUnload,
  },
};

/**
 * Forward an Ollama create only if it is a context-size copy of an installed
 * model, within the model's limit.
 *
 * @param req - The create request
 * @param res - Express response
 * @param base - Ollama's address
 * @param forward - Forwarding options
 */
async function forwardCheckedCreate(
  req: Request,
  res: Response,
  base: URL,
  forward: ForwardOptions,
): Promise<void> {
  const create = await checkedBody(
    req,
    res,
    parseOllamaCreate,
    "creates a context-size copy of an installed model",
  );

  if (create == null) {
    return;
  }

  const gone = browserGoneSignal(res);

  try {
    const tags = await upstreamJson(base, "/api/tags", gone);
    const installed = ((tags.models ?? []) as { name?: unknown }[]).flatMap(
      (m) => (typeof m.name === "string" ? [m.name] : []),
    );

    if (!isInstalled(installed, create.from)) {
      refuseProxyRequest(
        res,
        400,
        `${create.from} isn't installed, and the relay doesn't download models.`,
      );

      return;
    }

    // Create replaces a model of the same name, so never one that's already
    // there: through the relay, anyone could overwrite an installed model.
    // A copy that exists is what the caller wants anyway.
    if (isInstalled(installed, create.model)) {
      res.status(200).json({ status: "success" });

      return;
    }

    const max =
      showMaxContext(
        await upstreamJson(base, "/api/show", gone, { model: create.from }),
      ) ?? MAX_UNKNOWN_CONTEXT;

    if (create.numCtx > max) {
      refuseProxyRequest(
        res,
        400,
        `${create.numCtx} tokens is more than ${create.from} supports (${max}).`,
      );

      return;
    }
  } catch {
    refuseUnreadable(res, forward);

    return;
  }

  forwardToModelServer(req, res, new URL("/api/create", base), {
    ...forward,
    body: ollamaCreateBody(create),
  });
}

/**
 * Forward an LM Studio load only for a model it lists, within its limit.
 *
 * @param req - The load request
 * @param res - Express response
 * @param base - LM Studio's address
 * @param forward - Forwarding options
 */
async function forwardCheckedLoad(
  req: Request,
  res: Response,
  base: URL,
  forward: ForwardOptions,
): Promise<void> {
  const load = await checkedBody(
    req,
    res,
    parseLmStudioLoad,
    "loads a model it lists",
  );

  if (load == null) {
    return;
  }

  const gone = browserGoneSignal(res);

  try {
    const listed = await upstreamJson(base, "/api/v1/models", gone);
    const refusal = refuseLmStudioLoad(
      load,
      (listed.models ?? []) as unknown[],
    );

    if (refusal != null) {
      refuseProxyRequest(res, 400, refusal);

      return;
    }
  } catch {
    refuseUnreadable(res, forward);

    return;
  }

  forwardToModelServer(req, res, new URL("/api/v1/models/load", base), {
    ...forward,
    body: JSON.stringify({
      model: load.model,
      context_length: load.contextLength,
    }),
  });
}

/**
 * Forward an LM Studio unload with only its instance id.
 *
 * @param req - The unload request
 * @param res - Express response
 * @param base - LM Studio's address
 * @param forward - Forwarding options
 */
async function forwardCheckedUnload(
  req: Request,
  res: Response,
  base: URL,
  forward: ForwardOptions,
): Promise<void> {
  const unload = await checkedBody(
    req,
    res,
    parseLmStudioUnload,
    "unloads an instance",
  );

  if (unload == null) {
    return;
  }

  forwardToModelServer(req, res, new URL("/api/v1/models/unload", base), {
    ...forward,
    body: JSON.stringify({ instance_id: unload.instanceId }),
  });
}

// Read and check a request body, answering the refusal itself.
async function checkedBody<T>(
  req: Request,
  res: Response,
  parse: (text: string) => T | string,
  allowed: string,
): Promise<T | undefined> {
  const text = await readBody(req, MAX_BODY_BYTES);

  if (text == null) {
    refuseProxyRequest(res, 413, "That request is too big.");

    return undefined;
  }

  const parsed = parse(text);

  if (typeof parsed === "string") {
    refuseProxyRequest(
      res,
      400,
      `The local AI relay only ${allowed}. ${parsed}`,
    );

    return undefined;
  }

  return parsed;
}

function refuseUnreadable(res: Response, forward: ForwardOptions): void {
  refuseProxyRequest(
    res,
    502,
    `Couldn't check ${forward.serverName}'s models. Is it running?`,
  );
}

async function upstreamJson(
  base: URL,
  path: string,
  gone: AbortSignal,
  body?: unknown,
): Promise<Record<string, unknown>> {
  const response = await fetch(new URL(path, base), {
    signal: AbortSignal.any([AbortSignal.timeout(LOOKUP_TIMEOUT_MS), gone]),
    redirect: "error",
    ...(body !== undefined && {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  });

  if (!response.ok) {
    throw new Error(`${path} answered ${response.status}`);
  }

  return (await response.json()) as Record<string, unknown>;
}

/**
 * @param req - Express request, not yet read
 * @param limit - Most bytes to accept
 * @returns The body text, or null when it is longer than the limit
 */
function readBody(req: Request, limit: number): Promise<string | null> {
  return new Promise((resolve) => {
    const chunks: Buffer[] = [];
    let size = 0;

    req.on("data", (chunk: Buffer) => {
      size += chunk.length;

      if (size > limit) {
        chunks.length = 0;
        resolve(null);
        req.removeAllListeners("data");
        req.resume();

        return;
      }

      chunks.push(chunk);
    });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    // A request that drops mid-body ends here instead of waiting forever.
    const giveUp = () => resolve(null);

    req.on("error", giveUp);
    req.on("close", giveUp);
  });
}
