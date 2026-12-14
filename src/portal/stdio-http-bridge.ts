// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { type Client } from "@modelcontextprotocol/sdk/client/index.js";
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
import { CLIENT_TOOL_TIMEOUT_MS, VERSION } from "#src/shared/config.ts";
import { errorMessage } from "#src/shared/error-message.ts";
import { buildFallbackTools, type FallbackTool } from "./fallback-tools.ts";
import { logger } from "./file-logger.ts";
import { InFlightClients } from "./update/in-flight/in-flight-clients.ts";
import { isFullConnect } from "./update/full-connect-advice.ts";
import {
  answerOfflineCall,
  isHttpUrl,
  isSetupCall,
  MANAGE_TOOL,
  remoteHost,
} from "./offline/offline-call.ts";
import { type OfflineDeps, realOfflineDeps } from "./offline/offline-deps.ts";
import { invalidUrlResponse } from "./offline/offline-responses.ts";
import { forwardedCallFailure } from "./update/in-flight/forwarded-call-failure.ts";
import { setupDeadline, timeLeft } from "./setup/setup-deadline.ts";
import { forwardedSetupTimeout } from "./offline/setup-call-timeout.ts";
import { hostDeviceFromStatus } from "./device/host-device-status.ts";
import { type RunningDevice } from "./update/running-device.ts";
import { answerInstallWhenDeviceOlder } from "./update/answer-install-when-device-older.ts";
import { answerUpdateCall, isUpdateCall } from "./update/update-call.ts";
import { hintDeadline, withUpdateHint } from "./update/update-connect-hint.ts";
import { ConnectGate } from "./device/connect-gate.ts";
import { CONNECT_WAITS, type ConnectWaits } from "./device/connect-waits.ts";
import { createDeviceClient } from "./device/device-client.ts";
import { ReplyProbe } from "./device/reply-probe.ts";
import { type BridgeOptions, callerSmallModelMode } from "./portal-settings.ts";

interface CallToolRequest {
  params: {
    name: string;
    arguments?: Record<string, unknown>;
    _meta?: Record<string, unknown>;
  };
}

/**
 * stdio-to-HTTP bridge for MCP communication
 * Provides graceful fallback when Producer Pal is not running
 */
export class StdioHttpBridge {
  private httpUrl: string;
  // eslint-disable-next-line @typescript-eslint/no-deprecated -- Server needed for setRequestHandler proxying
  private mcpServer: Server | null = null;
  private httpClient: Client | null = null;
  private inFlight = new InFlightClients();
  private isConnected = false;
  // Whether a plain ppal-connect has worked here; ppal-manage's update words
  // its next step by it.
  private fullConnectSeen = false;
  private connectGate: ConnectGate;
  private fallbackTools: { tools: FallbackTool[] };
  // Whether the client may be holding a cached offline fallback list. Set when
  // we serve the fallback, cleared once we've told the client to re-list.
  private servedFallbackTools = false;
  private options: BridgeOptions;
  private offlineDeps: OfflineDeps;
  // Asked once per offline spell; reset when the device answers.
  private replyProbe: ReplyProbe;
  private connectWaits: ConnectWaits;

  constructor(
    httpUrl: string,
    options: BridgeOptions = {},
    offlineDeps: OfflineDeps = realOfflineDeps,
    connectWaits: ConnectWaits = CONNECT_WAITS,
  ) {
    this.httpUrl = httpUrl;
    this.options = options;
    this.offlineDeps = offlineDeps;
    this.connectGate = new ConnectGate({
      connected: () => this.httpClient != null && this.isConnected,
      connect: (limitMs) => this._doConnect(limitMs),
      closeClient: async () => await this.httpClient?.close(),
      callWaitMs: () => this._callWaitMs(),
      backgroundMs: connectWaits.backgroundMs,
    });
    this.connectWaits = connectWaits;
    this.replyProbe = new ReplyProbe(
      (mcpUrl) => this.offlineDeps.checkReply(mcpUrl),
      httpUrl,
    );
    this.fallbackTools = buildFallbackTools(options);
  }

  /**
   * The answer to a call while the device is unreachable.
   * @param request - The tool call
   * @param deadline - When a setup call must be done, as a `now()` time
   * @returns The response
   */
  private _answerOffline(request: CallToolRequest, deadline?: number) {
    return answerOfflineCall(
      {
        name: request.params.name,
        args: request.params.arguments ?? {},
        manageOffered: this._manageOffered(),
        connect: (timeoutMs) => this._ensureHttpConnection(timeoutMs),
        deadline,
        remoteHost: remoteHost(this.httpUrl),
        mcpUrl: this.httpUrl,
        replyAltered: () => this.replyProbe.altered(),
      },
      this.offlineDeps,
    );
  }

  /**
   * The answer to a ppal-manage call the portal gives itself, device up or not.
   * @param request - The tool call
   * @param deadline - When a setup call must be done, as a `now()` time
   * @returns The response, or null when the device should answer
   */
  private async _answerInPortal(request: CallToolRequest, deadline?: number) {
    const args = request.params.arguments ?? {};
    const manageOffered = this._manageOffered();
    const host = remoteHost(this.httpUrl);

    // The device being updated can't answer its own replacement.
    if (isUpdateCall(request.params.name, args, manageOffered)) {
      return await answerUpdateCall(
        args,
        this._runningDevice(deadline),
        this.offlineDeps,
        host,
      );
    }

    // An older device would install its own older script.
    return await answerInstallWhenDeviceOlder(
      { name: request.params.name, args, manageOffered, remoteHost: host },
      this._runningDevice(deadline),
      this.offlineDeps,
    );
  }

  /** @returns Whether this portal lists ppal-manage (small-model mode and `--disable-tools` drop it) */
  private _manageOffered(): boolean {
    return this.fallbackTools.tools.some((tool) => tool.name === MANAGE_TOOL);
  }

  // A kept probe result describes one outage, so it ends when the device was
  // connected and no longer is. (Not on every call: this runs while offline too.)
  private _markOffline(): void {
    if (this.isConnected) {
      this.replyProbe.reset();
    }

    this.isConnected = false;
  }

  // A connect with no limit of its own gets the setup call's time left.
  private _runningDevice(deadline?: number): RunningDevice {
    return {
      connect: (timeoutMs) =>
        this._ensureHttpConnection(timeoutMs ?? this._timeLeft(deadline)),
      version: () => this.httpClient?.getServerVersion()?.version,
      fullConnectSeen: () => this.fullConnectSeen,
      smallModelMode: () =>
        callerSmallModelMode(this.options.smallModelMode, this.httpUrl),
      hostDevice: (limitMs) => hostDeviceFromStatus(this.httpUrl, limitMs),
      // The next connect replaces the client and handshakes again; calls still
      // on the old one finish first.
      reset: () => this._markOffline(),
      toolsChanged: () => this._notifyToolListChanged(true),
    };
  }

  // Install, add and update share one budget from arrival (clients give up at 60 s).
  private _setupDeadline(request: CallToolRequest): number | undefined {
    const { name, arguments: args = {} } = request.params;

    return isSetupCall(name, args, this._manageOffered())
      ? setupDeadline(this.offlineDeps)
      : undefined;
  }

  private _timeLeft(deadline?: number): number | undefined {
    return deadline == null ? undefined : timeLeft(this.offlineDeps, deadline);
  }

  private _budgetSpent(deadline?: number): boolean {
    return deadline != null && this.offlineDeps.now() >= deadline;
  }

  // Explicit timeout rather than the SDK's 60s default, which would sit too
  // close to the device's ceiling. The upstream client's own deadline still
  // binds first — this only keeps our leg out of the way. A setup call gets
  // what is left of its budget instead, so handshake and call share one limit.
  private async _callOnDevice(
    client: Client,
    request: CallToolRequest,
    deadline?: number,
  ) {
    const timeout = this._timeLeft(deadline) ?? CLIENT_TOOL_TIMEOUT_MS;
    // The caller's _meta goes along (it tells the device a call came from
    // Codex's code mode), minus a progress token the device can't answer.
    const { progressToken: _progressToken, ...meta } =
      request.params._meta ?? {};
    const toolRequest = {
      name: request.params.name,
      arguments: request.params.arguments ?? {},
      ...(Object.keys(meta).length > 0 ? { _meta: meta } : {}),
    };

    return await this.inFlight.run(client, (signal) =>
      client.callTool(toolRequest, undefined, { timeout, signal }),
    );
  }

  private _createMisconfiguredUrlResponse() {
    return invalidUrlResponse(this.httpUrl);
  }

  // How long a call with no limit of its own waits for the connect. A device
  // already found silent this outage gets a short look: a device that is back
  // answers at once.
  private _callWaitMs(): number {
    if (this.replyProbe.heldSilent()) {
      return this.connectWaits.silentMs;
    }

    return remoteHost(this.httpUrl) == null
      ? this.connectWaits.localMs
      : this.connectWaits.remoteMs;
  }

  // See ConnectGate for who waits how long. A setup call passes its own limit.
  private async _ensureHttpConnection(timeoutMs?: number): Promise<void> {
    // Reuse a live client as-is. The settings ride on every request as headers,
    // so there is no device-side state to re-assert here — a device that
    // restarts under us (a fresh one dragged in with default settings, a
    // connector toggle) still sees this client's settings on its next call.
    if (this.httpClient && this.isConnected) {
      return;
    }

    // Concurrent tools/list and tools/call requests share one connect, so they
    // can't create duplicate clients.
    await this.connectGate.run(timeoutMs);
  }

  private async _doConnect(timeoutMs: number): Promise<void> {
    // Calls already on the old client finish before it closes.
    if (this.httpClient) {
      const old = this.httpClient;

      this.httpClient = null;
      await this.inFlight.retire(old);
    }

    // Create new connection
    const url = new URL(this.httpUrl); // throws for a bad URL; tool calls refuse one earlier

    try {
      const { client, transport: httpTransport } = createDeviceClient(
        url,
        {
          ...this.options,
          clientName: this.mcpServer?.getClientVersion()?.name,
        },
        () => this.replyProbe.altered(),
      );

      this.inFlight.failOnDrop(client);
      this.httpClient = client;

      // The timeout bounds initialize; closing aborts the rest of the handshake,
      // whose initialized notification has no timeout of its own.
      const timer = setTimeout(
        () => void client.close().catch(() => {}),
        timeoutMs,
      );

      try {
        await client.connect(httpTransport, { timeout: timeoutMs });
      } finally {
        clearTimeout(timer);
      }

      this.isConnected = true;
      this.replyProbe.reset();
      console.error("[Bridge] Connected to HTTP MCP server");

      this._notifyToolListChanged();
    } catch (error) {
      logger.error(`HTTP connection failed: ${errorMessage(error)}`);
      this._markOffline();

      if (this.httpClient) {
        try {
          await this.httpClient.close();
        } catch (closeError) {
          logger.error(
            `Error closing failed client: ${errorMessage(closeError)}`,
          );
        }

        this.httpClient = null;
      }

      throw new Error(
        `Failed to connect to Producer Pal MCP server at ${this.httpUrl}: ${errorMessage(error)}`,
        { cause: error },
      );
    }
  }

  /**
   * Tell the client to re-list tools after an offline→online transition, but
   * only if it was ever served the offline fallback. That list reflects the
   * portal's own config and can't see device-side settings (e.g. Direct Live
   * API toggled on the device rather than forced here), and clients like Claude
   * Desktop cache the tool list forever otherwise. The stateless HTTP server
   * can't send this itself — each POST /mcp is a fresh server — but the portal
   * holds the stdio connection, so it can.
   *
   * Fire-and-forget, and it must stay that way: this runs inside _doConnect's
   * try block, so letting a send failure escape would turn a working connection
   * into a "cannot connect to Ableton Live" error. The whole send is wrapped —
   * a throw and a rejection are equally fatal here.
   *
   * One direction only. Going offline needs no nudge: the next tools/list
   * serves the fallback anyway, and notifying from that handler would ask the
   * client to re-list the list it is already fetching.
   *
   * @param force - Send it even when no fallback list was served: a device
   *   update can change the real list too
   */
  private _notifyToolListChanged(force = false): void {
    if (!force && !this.servedFallbackTools) {
      return;
    }

    const server = this.mcpServer;

    if (server == null) {
      return;
    }

    logger.info("Sending tools/list_changed after reconnecting");

    void (async () => {
      try {
        await server.sendToolListChanged();
        // Cleared only once the nudge is actually out. Clearing up front spends
        // the flag on a send that failed, and nothing retries it — the client
        // keeps the cached offline list until it restarts. A duplicate nudge (a
        // reconnect racing this one) only costs an extra re-list.
        this.servedFallbackTools = false;
      } catch (error) {
        logger.error(
          `Failed to send tools/list_changed: ${errorMessage(error)}`,
        );
      }
    })();
  }

  async start(): Promise<void> {
    logger.info(`Starting stdio-to-HTTP bridge`);
    logger.debug(`[Bridge] Target HTTP URL: ${this.httpUrl}`);

    // Create MCP server that will handle stdio connections
    // eslint-disable-next-line @typescript-eslint/no-deprecated -- Server needed for setRequestHandler proxying
    this.mcpServer = new Server(
      {
        name: "stdio-http-bridge",
        version: VERSION,
      },
      {
        capabilities: {
          // listChanged so the portal can nudge clients to re-list after the
          // device comes online — see _notifyToolListChanged.
          tools: { listChanged: true },
        },
      },
    );

    // Set up request handlers
    this.mcpServer.setRequestHandler(ListToolsRequestSchema, async () => {
      logger.debug(`[Bridge] Handling tools/list request`);

      // Always try to connect to HTTP server first
      try {
        await this._ensureHttpConnection();
        // httpClient is guaranteed non-null after successful _ensureHttpConnection()
        const client = this.httpClient as Client;
        const result = await this.inFlight.run(client, (signal) =>
          client.listTools(undefined, { signal }),
        );

        logger.debug(`[Bridge] tools/list successful via HTTP`);

        return result;
      } catch (error) {
        logger.debug(
          `[Bridge] HTTP tools/list failed, using fallback: ${errorMessage(error)}`,
        );
        this._markOffline();
      }

      // Return fallback tools when HTTP is not available
      logger.debug(`[Bridge] Returning fallback tools list`);
      this.servedFallbackTools = true;

      return this.fallbackTools;
    });

    this.mcpServer.setRequestHandler(
      CallToolRequestSchema,
      async (request: CallToolRequest) => {
        logger.debug(
          `[Bridge] Tool call: ${request.params.name} ${JSON.stringify(request.params.arguments)}`,
        );

        // Before anything else: the answers below act on this machine, and they
        // can't tell which computer a URL they can't read points at.
        if (!isHttpUrl(this.httpUrl)) {
          logger.debug("[Bridge] Not an http(s) URL, so not asking it");

          return this._createMisconfiguredUrlResponse();
        }

        const deadline = this._setupDeadline(request);
        const budgetEnd = deadline ?? setupDeadline(this.offlineDeps);
        const own = await this._answerInPortal(request, deadline);

        if (own != null) {
          return own;
        }

        const args = request.params.arguments ?? {};

        // The client this call is on, if it got that far
        let client: Client | null = null;

        // Always try to connect to HTTP server first
        try {
          await this._ensureHttpConnection(this._timeLeft(deadline));
          client = this.httpClient as Client;

          // A setup call that used its budget getting connected sends nothing.
          if (this._budgetSpent(deadline)) {
            return forwardedSetupTimeout(args, false);
          }

          // httpClient is guaranteed non-null after successful _ensureHttpConnection()
          const result = await this._callOnDevice(client, request, deadline);

          logger.debug(
            `[Bridge] Tool call successful for ${request.params.name}`,
          );

          this.fullConnectSeen ||= isFullConnect(
            { name: request.params.name, args },
            result,
          );

          return await withUpdateHint(
            result,
            {
              name: request.params.name,
              manageOffered: this._manageOffered(),
              remoteHost: remoteHost(this.httpUrl),
            },
            this._runningDevice(hintDeadline(this.offlineDeps, budgetEnd)),
          );
        } catch (error) {
          logger.error(
            `HTTP tool call failed for ${request.params.name}: ${errorMessage(error)}`,
          );

          const failure = forwardedCallFailure(error, args, deadline != null);

          // A call on a client we've since replaced says nothing about the new one.
          if (
            failure.connectionLost &&
            (client == null || client === this.httpClient)
          ) {
            this._markOffline();
          }

          if (failure.response != null) {
            return failure.response;
          }
        }

        // Producer Pal is not available: do what can be done without it, or say
        // how to get it running.
        logger.debug(
          `[Bridge] Connectivity problem detected. Answering offline`,
        );

        return await this._answerOffline(request, deadline);
      },
    );

    // Connect stdio transport
    const transport = new StdioServerTransport();

    await this.mcpServer.connect(transport);

    logger.info(`stdio-to-HTTP bridge started successfully`);
    logger.debug(`[Bridge] HTTP connected: ${this.isConnected}`);
  }

  async stop(): Promise<void> {
    if (this.httpClient) {
      try {
        await this.httpClient.close();
      } catch (error) {
        logger.error(`Error closing HTTP client: ${errorMessage(error)}`);
      }

      this.httpClient = null;
    }

    await this.inFlight.closeAll();

    if (this.mcpServer) {
      try {
        await this.mcpServer.close();
      } catch (error) {
        logger.error(`Error closing MCP server: ${errorMessage(error)}`);
      }

      this.mcpServer = null;
    }

    this._markOffline();
    logger.info(`stdio-to-HTTP bridge stopped`);
  }
}
