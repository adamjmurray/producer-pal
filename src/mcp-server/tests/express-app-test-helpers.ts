// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { type IncomingMessage, type Server, request } from "node:http";
import { type AddressInfo } from "node:net";
import express from "express";
import Max from "max-api";
import { afterAll, beforeAll, type Mock, vi } from "vitest";
import { DEFAULT_NOTATION, type Notation } from "#src/shared/notation.ts";
import { type CallLiveApiFunction } from "../create-mcp-server.ts";
import { registerRestApiRoutes } from "../routes/rest-api-routes.ts";

export type MockMax = typeof Max & {
  handlers: Map<string, (input: unknown) => void>;
};

export const mockMax = Max as MockMax;

/**
 * Build a helper that POSTs JSON to a config URL.
 *
 * @param configUrl - The fully-qualified /config endpoint
 * @returns Fetch helper that posts a JSON body
 */
export function makePostConfig(
  configUrl: string,
): (body: object) => Promise<Response> {
  return (body: object) =>
    fetch(configUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
}

/**
 * Start a fresh Express app on an ephemeral port, hand `run` its base URL, and
 * close the server afterwards. Call `vi.resetModules()` first when the test
 * needs the app built from an unprimed module graph.
 *
 * @param run - Receives the running app's base URL
 * @returns Whatever `run` returns
 */
export async function withExpressApp<T>(
  run: (baseUrl: string) => Promise<T>,
): Promise<T> {
  const { createExpressApp } = await import("../create-express-app.ts");
  const app = createExpressApp();
  const server = await new Promise<Server>((resolve) => {
    const s = app.listen(0, () => resolve(s));
  });
  const port = (server.address() as AddressInfo).port;

  try {
    return await run(`http://localhost:${port}`);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

interface ExpressAppTestState {
  server: Server | undefined;
  baseUrl: string;
  serverUrl: string;
  configUrl: string;
  postConfig: (body: object) => Promise<Response>;
}

/**
 * Set up an Express app server for testing.
 * Registers beforeAll/afterAll hooks to start and stop the server.
 *
 * @param options - Setup options
 * @param options.beforeStart - Optional callback to run before starting the server
 * @param options.enableDevFeatures - Set ENABLE_CODE_EXEC env var before server start
 * @param options.enableLiveApi - POST /config { liveApiEnabled: true } after server start
 * @returns Test state with server and URL references
 */
export function setupExpressAppServer(
  options: {
    beforeStart?: () => void;
    enableDevFeatures?: boolean;
    enableLiveApi?: boolean;
  } = {},
): ExpressAppTestState {
  const state: ExpressAppTestState = {
    server: undefined,
    baseUrl: "",
    serverUrl: "",
    configUrl: "",
    postConfig: () => {
      throw new Error("postConfig used before server started");
    },
  };

  const prevEnv: Partial<Record<DevFeatureEnvVar, string | undefined>> = {};

  beforeAll(async () => {
    if (options.enableDevFeatures) {
      prevEnv.ENABLE_CODE_EXEC = process.env.ENABLE_CODE_EXEC;
      process.env.ENABLE_CODE_EXEC = "true";
    }

    options.beforeStart?.();

    const { createExpressApp } = await import("../create-express-app.ts");
    const app = createExpressApp();
    const port = await new Promise<number>((resolve) => {
      state.server = app.listen(0, () => {
        // eslint-disable-next-line @typescript-eslint/no-non-null-assertion -- server is assigned on the line above
        resolve((state.server!.address() as AddressInfo).port);
      });
    });

    state.baseUrl = `http://localhost:${port}`;
    state.serverUrl = `${state.baseUrl}/mcp`;
    state.configUrl = `${state.baseUrl}/config`;
    state.postConfig = makePostConfig(state.configUrl);

    if (options.enableLiveApi) {
      await state.postConfig({ liveApiEnabled: true });
    }
  });

  afterAll(async () => {
    if (state.server) {
      await new Promise<void>((resolve) =>
        state.server?.close(() => resolve()),
      );
    }

    // Restore env so a thread-pool run can't leak these into another test file.
    if (options.enableDevFeatures) {
      restoreEnv("ENABLE_CODE_EXEC", prevEnv.ENABLE_CODE_EXEC);
    }
  });

  return state;
}

type DevFeatureEnvVar = "ENABLE_CODE_EXEC";

/**
 * Restore an env var to its prior value, deleting it if it was unset before.
 *
 * @param name - The env var to restore
 * @param prev - The value captured before the test overwrote it
 * @returns Nothing
 */
function restoreEnv(name: DevFeatureEnvVar, prev: string | undefined): void {
  if (prev == null) {
    delete process.env[name];
  } else {
    process.env[name] = prev;
  }
}

interface RestRoutesTestState {
  baseUrl: string;
  callLiveApi: Mock<CallLiveApiFunction>;
}

/**
 * Set up an Express server that only registers the REST API routes.
 * Registers beforeAll/afterAll hooks to start and stop the server.
 *
 * @param options - Setup options
 * @param options.getConfig - Function returning the runtime config (tools +
 *   liveApiEnabled; notation defaults to bar|beat and smallModelMode to false
 *   when omitted)
 * @returns Test state with base URL and the shared callLiveApi mock
 */
export function setupRestRoutesServer(options: {
  getConfig: () => {
    tools: string[];
    liveApiEnabled: boolean;
    notation?: Notation;
    smallModelMode?: boolean;
  };
}): RestRoutesTestState {
  const callLiveApi = vi.fn<CallLiveApiFunction>();

  const getConfig = (): {
    tools: string[];
    liveApiEnabled: boolean;
    sampleAudioEnabled: boolean;
    notation: Notation;
    smallModelMode: boolean;
  } => {
    const config = options.getConfig();

    return {
      notation: DEFAULT_NOTATION,
      smallModelMode: false,
      // On, so every suite also shows REST never offers it.
      sampleAudioEnabled: true,
      ...config,
    };
  };

  const state: RestRoutesTestState = {
    baseUrl: "",
    callLiveApi,
  };
  let server: Server | undefined;

  beforeAll(async () => {
    const app = express();

    app.use(express.json());
    // The per-request profile is ignored here: what consumes it is the connect
    // enrichment, covered end-to-end against the real app in
    // create-express-app-tool-gating.test.ts.
    registerRestApiRoutes(app, getConfig, () => callLiveApi);

    server = app.listen(0);
    await new Promise<void>((resolve) => server?.once("listening", resolve));
    const port = (server.address() as AddressInfo).port;

    state.baseUrl = `http://localhost:${port}`;
  });

  afterAll(async () => {
    if (server) {
      await new Promise<void>((resolve) => server?.close(() => resolve()));
    }
  });

  return state;
}

/**
 * Collect a response's body as text.
 *
 * @param res - The response
 * @param done - Called with the status and body once the response ends
 */
export function readResponse(
  res: IncomingMessage,
  done: (status: number, text: string) => void,
): void {
  let text = "";

  res.setEncoding("utf8");
  res.on("data", (chunk: string) => (text += chunk));
  res.on("end", () => done(res.statusCode ?? 0, text));
}

/**
 * Send a request through node:http, which (unlike fetch) lets the test set Host
 * and send a raw path.
 *
 * @param port - The port on 127.0.0.1
 * @param options - Path, method, headers and body
 * @param options.path - Raw request path
 * @param options.method - HTTP method
 * @param options.headers - Headers to send, Host included
 * @param options.body - The request body, if any
 * @returns The response status and raw body
 */
export function sendRaw(
  port: number,
  options: {
    path: string;
    method: string;
    headers: Record<string, string | number>;
    body?: string;
  },
): Promise<{ status: number; body: string }> {
  const { path, method, headers, body } = options;

  return new Promise((resolve, reject) => {
    const req = request(
      { host: "127.0.0.1", port, path, method, headers },
      (res) =>
        readResponse(res, (status, text) => resolve({ status, body: text })),
    );

    req.on("error", reject);
    req.end(body);
  });
}
