// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

/**
 * Calls to a local model server's own API (Ollama, LM Studio), shared by the
 * chat UI and the eval scripts. The scripts run these files directly, which
 * can't resolve the web UI's extensionless imports, so these files import
 * nothing. Don't add an import.
 */

const QUICK_TIMEOUT_MS = 10_000;

export interface ServerReply {
  ok: boolean;
  /** Parsed body, or undefined when it wasn't a JSON object */
  json?: Record<string, unknown>;
  text: string;
  /** What went wrong, as the server says it: its error message, else the body */
  error: string;
}

/** Calls one server's endpoint. Resolves to the server's reply, even a failed one. */
export type LocalServerCall = (
  path: string,
  body?: unknown,
  timeoutMs?: number,
) => Promise<ServerReply>;

export type LocalServerKind = "ollama" | "lmstudio";

/**
 * Make a call function for a local server.
 *
 * @param serverName - What to call the server in errors, e.g. "Ollama"
 * @param root - Server root, including any path prefix
 * @returns The call: a GET, or a POST of JSON when it has a body. It throws
 *   when the server can't be reached or doesn't answer in time.
 */
export function localServerCall(
  serverName: string,
  root: string,
): LocalServerCall {
  return (path, body, timeoutMs = QUICK_TIMEOUT_MS) =>
    requestLocalServer(serverName, root, path, body, timeoutMs);
}

/**
 * Tell which local server answers at a root: Ollama has `/api/version`, LM
 * Studio has a `models` list at `/api/v1/models`.
 *
 * @param root - Server root, including any path prefix
 * @returns The server kind
 * @throws Error when the server can't be reached or is neither
 */
export async function detectLocalServer(
  root: string,
): Promise<LocalServerKind> {
  const call = localServerCall("the local server", root);
  const version = await call("/api/version");

  if (version.ok && typeof version.json?.version === "string") {
    return "ollama";
  }

  const models = await call("/api/v1/models");

  if (models.ok && Array.isArray(models.json?.models)) {
    return "lmstudio";
  }

  throw new Error(
    `The server at ${root} is neither Ollama (/api/version) nor LM Studio (/api/v1/models).`,
  );
}

async function requestLocalServer(
  serverName: string,
  root: string,
  path: string,
  body: unknown,
  timeoutMs: number,
): Promise<ServerReply> {
  let response: Response;

  try {
    response = await fetch(`${root}${path}`, {
      signal: AbortSignal.timeout(timeoutMs),
      ...(body !== undefined && {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      }),
    });
  } catch (error) {
    const timedOut = error instanceof Error && error.name === "TimeoutError";

    throw new Error(
      timedOut
        ? `${serverName} at ${root} didn't answer ${path} within ${timeoutMs / 1000}s.`
        : `Can't reach ${serverName} at ${root}: ${thrownMessage(error)}${causeCode(error)}`,
      { cause: error },
    );
  }

  const text = await response.text();
  const json = parseObject(text);

  return {
    ok: response.ok,
    json,
    text,
    error: serverError(json) ?? (text.trim() || "no details"),
  };
}

// Ollama sends `{error: "…"}`, LM Studio `{error: {message: "…"}}`.
function serverError(
  json: Record<string, unknown> | undefined,
): string | undefined {
  const error = json?.error;
  const message =
    typeof error === "object" && error != null
      ? (error as { message?: unknown }).message
      : error;

  return typeof message === "string" && message !== "" ? message : undefined;
}

function thrownMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function causeCode(error: unknown): string {
  const code = (error as { cause?: { code?: unknown } } | null)?.cause?.code;

  return typeof code === "string" ? ` (${code})` : "";
}

function parseObject(text: string): Record<string, unknown> | undefined {
  try {
    const parsed: unknown = JSON.parse(text);

    return parsed != null && typeof parsed === "object"
      ? (parsed as Record<string, unknown>)
      : undefined;
  } catch {
    return undefined;
  }
}
