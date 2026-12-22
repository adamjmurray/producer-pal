// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it, vi } from "vitest";
import { setConfig, siblingUrl } from "#evals/shared/config.ts";

describe("siblingUrl", () => {
  it("swaps the trailing /mcp segment", () => {
    expect(siblingUrl("http://localhost:3350/mcp", "config")).toBe(
      "http://localhost:3350/config",
    );
  });

  it("leaves a mcp in the host alone", () => {
    expect(siblingUrl("http://mcp.local:3350/mcp", "config")).toBe(
      "http://mcp.local:3350/config",
    );
  });

  it("leaves a /mcp earlier in the path alone", () => {
    expect(siblingUrl("http://host:3350/mcp/proxy/mcp", "config")).toBe(
      "http://host:3350/mcp/proxy/config",
    );
  });

  it("leaves a URL that does not end in /mcp as it is", () => {
    expect(siblingUrl("http://host:3350/other", "config")).toBe(
      "http://host:3350/other",
    );
  });
});

describe("setConfig", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  /**
   * Stub fetch to answer a POST with this config.
   * @param echoed - The config the server says it holds
   * @param status - The HTTP status
   */
  function stubServer(echoed: object, status = 200): void {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify(echoed), {
          status,
          headers: { "Content-Type": "application/json" },
        }),
      ),
    );
  }

  it("accepts remoteScriptEnabled false when the server echoes it", async () => {
    stubServer({ remoteScriptEnabled: false });
    await expect(
      setConfig({ remoteScriptEnabled: false }),
    ).resolves.toBeUndefined();
  });

  it("throws when an older build drops remoteScriptEnabled false", async () => {
    stubServer({ smallModelMode: false });
    await expect(setConfig({ remoteScriptEnabled: false })).rejects.toThrow(
      /ignored remoteScriptEnabled.*Rebuild the device/,
    );
  });

  it("throws when an older build drops remoteScriptMinVersion", async () => {
    stubServer({});
    await expect(
      setConfig({ remoteScriptMinVersion: "9.0.0" }),
    ).rejects.toThrow(/ignored remoteScriptMinVersion/);
  });

  it("accepts remoteScriptMinVersion when the server echoes it", async () => {
    stubServer({ remoteScriptMinVersion: "9.0.0" });
    await expect(
      setConfig({ remoteScriptMinVersion: "9.0.0" }),
    ).resolves.toBeUndefined();
  });

  it("lets the reset through an older build, which ignores both fields", async () => {
    stubServer({});
    await expect(
      setConfig({ remoteScriptEnabled: true, remoteScriptMinVersion: null }),
    ).resolves.toBeUndefined();
  });

  it("puts the server's error text in the thrown error", async () => {
    stubServer({ error: "remoteScriptEnabled can only be set locally" }, 403);
    await expect(setConfig({ remoteScriptEnabled: false })).rejects.toThrow(
      "Failed to set config: 403: remoteScriptEnabled can only be set locally",
    );
  });

  it("still throws on a failed status", async () => {
    stubServer({}, 500);
    await expect(setConfig({ smallModelMode: true })).rejects.toThrow(
      "Failed to set config: 500",
    );
  });
});

describe("resetConfig", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  /**
   * Load resetConfig for an MCP_URL and return the body it posts.
   * @param mcpUrl - The MCP_URL the module sees
   * @param options - Passed to resetConfig
   * @returns The parsed request body
   */
  async function resetBody(
    mcpUrl: string,
    options?: { keepProjectContext?: boolean; liveApiEnabled?: boolean },
  ): Promise<Record<string, unknown>> {
    vi.stubEnv("MCP_URL", mcpUrl);
    vi.resetModules();

    const fetchMock = vi
      .fn()
      .mockResolvedValue(new Response("{}", { status: 200 }));

    vi.stubGlobal("fetch", fetchMock);

    const { resetConfig } = await import("#evals/shared/config.ts");

    await resetConfig(options);

    const init = fetchMock.mock.calls[0]?.[1] as { body: string };

    return JSON.parse(init.body) as Record<string, unknown>;
  }

  it.each([
    "http://localhost:3350/mcp",
    "http://127.0.0.1:3350/mcp",
    "http://[::1]:3350/mcp",
  ])("resets the remote script switches on %s", async (url) => {
    const body = await resetBody(url);

    expect(body.remoteScriptEnabled).toBe(true);
    expect(body.remoteScriptMinVersion).toBeNull();
    expect(body.scratchConfig).toBe(false);
  });

  it("leaves the switches out for a server on another machine", async () => {
    const body = await resetBody("http://192.168.1.100:3350/mcp");

    expect(body).not.toHaveProperty("remoteScriptEnabled");
    expect(body).not.toHaveProperty("remoteScriptMinVersion");
    expect(body).not.toHaveProperty("scratchConfig");
    expect(body.smallModelMode).toBe(false);
  });

  it("empties the project context unless asked to keep it", async () => {
    const url = "http://localhost:3350/mcp";

    const emptied = await resetBody(url);
    const kept = await resetBody(url, { keepProjectContext: true });

    expect(emptied.projectContext).toBe("");
    expect(kept).not.toHaveProperty("projectContext");
  });

  it("restores the Direct Live API setting only when given one", async () => {
    const url = "http://localhost:3350/mcp";

    expect(await resetBody(url)).not.toHaveProperty("liveApiEnabled");
    expect(await resetBody(url, { liveApiEnabled: false })).toStrictEqual(
      expect.objectContaining({ liveApiEnabled: false }),
    );
    expect(await resetBody(url, { liveApiEnabled: true })).toStrictEqual(
      expect.objectContaining({ liveApiEnabled: true }),
    );
  });
});

describe("useScratchConfig", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  /**
   * Load useScratchConfig for an MCP_URL, with a server that echoes `echoed`.
   * @param mcpUrl - The MCP_URL the module sees
   * @param echoed - The config the server answers with
   * @returns The function and the fetch mock
   */
  async function load(
    mcpUrl: string,
    echoed: object,
  ): Promise<{
    run: () => Promise<void>;
    resetOnInterrupt: (cleanup: () => Promise<unknown>) => void;
    fetchMock: ReturnType<typeof vi.fn>;
  }> {
    vi.stubEnv("MCP_URL", mcpUrl);
    vi.resetModules();

    const fetchMock = vi
      .fn()
      .mockResolvedValue(new Response(JSON.stringify(echoed), { status: 200 }));

    vi.stubGlobal("fetch", fetchMock);
    // Keep the Ctrl-C hook from outliving the test.
    vi.spyOn(process, "once").mockReturnValue(process);

    const { resetOnInterrupt, useScratchConfig } =
      await import("#evals/shared/config.ts");

    return { run: useScratchConfig, resetOnInterrupt, fetchMock };
  }

  it("asks a local server for a scratch folder", async () => {
    const { run, fetchMock } = await load("http://localhost:3350/mcp", {
      scratchConfig: true,
    });

    await run();

    const init = fetchMock.mock.calls[0]?.[1] as { body: string };

    expect(JSON.parse(init.body)).toStrictEqual({ scratchConfig: true });
  });

  /**
   * Send the process a signal its hook is waiting for, and wait for the exit.
   * @param signal - The signal
   * @param code - The exit code the hook should use
   */
  async function interrupt(
    signal: "SIGINT" | "SIGTERM",
    code: number,
  ): Promise<void> {
    const exit = vi
      .spyOn(process, "exit")
      .mockImplementation(() => undefined as never);
    const handler = vi
      .mocked(process.once)
      .mock.calls.find(([name]) => name === signal)?.[1] as () => void;

    handler();
    await vi.waitFor(() => expect(exit).toHaveBeenCalledWith(code));
  }

  it("puts the server back on the real folder on Ctrl-C", async () => {
    const { run, fetchMock } = await load("http://localhost:3350/mcp", {
      scratchConfig: true,
    });

    await run();
    await interrupt("SIGINT", 130);

    const init = fetchMock.mock.calls[1]?.[1] as { body: string };

    expect(JSON.parse(init.body)).toStrictEqual({ scratchConfig: false });
  });

  it("runs the caller's cleanup on Ctrl-C instead", async () => {
    const { run, resetOnInterrupt, fetchMock } = await load(
      "http://localhost:3350/mcp",
      { scratchConfig: true },
    );
    const cleanup = vi.fn(async () => {});

    resetOnInterrupt(cleanup);
    await run();
    await interrupt("SIGTERM", 143);

    expect(cleanup).toHaveBeenCalledOnce();
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it("runs the caller's cleanup before any config call was made", async () => {
    const { resetOnInterrupt, fetchMock } = await load(
      "http://localhost:3350/mcp",
      {},
    );
    const cleanup = vi.fn(async () => {});

    resetOnInterrupt(cleanup);
    await interrupt("SIGINT", 130);

    expect(cleanup).toHaveBeenCalledOnce();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("throws when an older build ignores it", async () => {
    const { run } = await load("http://localhost:3350/mcp", {});

    await expect(run()).rejects.toThrow(/ignored scratchConfig/);
  });

  it("refuses a server on another machine", async () => {
    const { run, fetchMock } = await load("http://192.168.1.100:3350/mcp", {});

    await expect(run()).rejects.toThrow(/user's memory out of the run/);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
