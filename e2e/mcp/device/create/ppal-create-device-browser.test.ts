// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

/**
 * E2E tests for ppal-create-device loading a device from Live's browser through
 * the Producer Pal remote script. Loads the LFO (a Max for Live device) by a browser path picked by
 * Live version: 12.4 lists it under Audio Effects, older Live under Max for Live
 * > Max Audio Effect. Not by bare name: a Live 12.4 with an older Max for Live
 * pack lists it in both, so the name is ambiguous. Never a machine-specific
 * plug-in, except where a test skips without one. The second suite picks a
 * plug-in's format by browser path, hosted and native, and needs the wrappers
 * installed (`npm run install:plugin-host`).
 *
 * Uses: e2e-test-set (rt0 is a return track)
 * See: e2e/live-sets/specs/e2e-test-set-spec.md
 *
 * Run with: npm run e2e:mcp -- device/create/ppal-create-device-browser
 */
import { existsSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { siblingUrl } from "#evals/shared/config.ts";
import { MCP_URL } from "#evals/shared/mcp-url.ts";
import { sameVendor } from "#src/mcp-server/live-library/query/plugins/same-vendor.ts";
import { resolveRemoteScriptPort } from "#src/mcp-server/rpc/remote-script/remote-script-client.ts";
import {
  createMidiTrack,
  getToolErrorMessage,
  isToolError,
  parseToolResult,
  readIdAtPath,
  setupMcpTestContext,
  sleep,
  trackIndexFromPath,
} from "../../mcp-test-helpers";
import {
  REMOTE_SCRIPT_E2E,
  requireRemoteScript,
} from "../helpers/remote-script-test-helpers";
import { readChainCount } from "../helpers/chain-count-test-helpers";
import { readTrackCount } from "../helpers/track-count-test-helpers";
import {
  LIBRARY_NEEDS,
  liveVersionAtLeast,
  skipBeforeLive,
} from "../../workflow/helpers/server-capability-test-helpers";

describe.skipIf(!REMOTE_SCRIPT_E2E)(
  "ppal-create-device — devices from Live's browser",
  () => {
    requireRemoteScript();

    const ctx = setupMcpTestContext();

    let lfoPath: string | undefined;

    /**
     * The LFO's browser path on the running Live, read once.
     * @returns Its path under Audio Effects or Max for Live
     */
    async function lfoBrowserPath(): Promise<string> {
      lfoPath ??= (await liveVersionAtLeast(ctx.client!, "12.4"))
        ? "Audio Effects/LFO"
        : "Max for Live/Max Audio Effect/LFO";

      return lfoPath;
    }

    /**
     * Create a device and parse the result.
     * @param deviceName - Device to create
     * @param path - Insertion path
     * @returns The new device
     */
    async function createDevice(
      deviceName: string,
      path: string,
    ): Promise<CreateDeviceResult> {
      const created = parseToolResult<CreateDeviceResult>(
        await ctx.client!.callTool({
          name: "ppal-create-device",
          arguments: { deviceName, path },
        }),
      );

      await sleep(100);

      return created;
    }

    /**
     * A fresh track to build on, so the Set's own tracks stay intact.
     * @param type - Track type
     * @returns The new track's index
     */
    async function createTrack(type: "midi" | "audio"): Promise<number> {
      const track = parseToolResult<{ path: string }>(
        await ctx.client!.callTool({
          name: "ppal-create-track",
          arguments: { type },
        }),
      );

      await sleep(100);

      return trackIndexFromPath(track.path);
    }

    const chainCount = (rackPath: string): Promise<number> =>
      readChainCount(ctx.client!, rackPath);

    // How many regular tracks the Set has, to prove the temp track is gone.
    const trackCount = (): Promise<number> => readTrackCount(ctx.client!);

    // The id of the device at a path, to check a result's path names it.
    const idAt = (path: string): Promise<string> =>
      readIdAtPath(ctx.client!, "ppal-read-device", path);

    it("appends LFO to a track and leaves no temp track behind", async () => {
      const trackIndex = await createTrack("audio");
      const before = await trackCount();
      const lfo = await createDevice(
        await lfoBrowserPath(),
        `t${trackIndex}/d+`,
      );

      expect(lfo.path).toMatch(new RegExp(`^t${trackIndex}/d\\d+$`));
      expect(await idAt(lfo.path)).toBe(lfo.id);
      expect(await trackCount()).toBe(before);
    });

    it("inserts LFO at an index", async () => {
      const trackIndex = await createTrack("audio");

      await createDevice("Compressor", `t${trackIndex}/d+`);

      const lfo = await createDevice(
        await lfoBrowserPath(),
        `t${trackIndex}/d0`,
      );

      expect(lfo.path).toBe(`t${trackIndex}/d0`);
      expect(await idAt(lfo.path)).toBe(lfo.id);
    });

    it("loads LFO into a rack chain", async () => {
      const trackIndex = await createTrack("audio");
      const rack = await createDevice("Audio Effect Rack", `t${trackIndex}`);
      const lfo = await createDevice(
        await lfoBrowserPath(),
        `${rack.path}/c0/d+`,
      );

      expect(lfo.path.startsWith(`${rack.path}/c0/d`)).toBe(true);
      expect(await idAt(lfo.path)).toBe(lfo.id);
    });

    // An item whose kind the browser gives is refused before the load, so the
    // rack keeps its chains and no temp track is made.
    it("refuses a browser instrument into an Audio Effect Rack's c+, making nothing", async () => {
      const trackIndex = await createTrack("audio");
      const rack = await createDevice("Audio Effect Rack", `t${trackIndex}`);
      const chainsBefore = await chainCount(rack.path);
      const tracksBefore = await trackCount();
      const result = await ctx.client!.callTool({
        name: "ppal-create-device",
        arguments: {
          deviceName: "Instruments/Operator",
          path: `${rack.path}/c+`,
        },
      });

      expect(isToolError(result)).toBe(true);
      expect(getToolErrorMessage(result)).toMatch(
        /takes only audio effects; ".*Operator" is an instrument$/,
      );
      expect(await chainCount(rack.path)).toBe(chainsBefore);
      expect(await trackCount()).toBe(tracksBefore);
    });

    it("loads LFO onto a return track", async () => {
      const before = await trackCount();
      const lfo = await createDevice(await lfoBrowserPath(), "rt0/d+");

      expect(lfo.path).toMatch(/^rt0\/d\d+$/);
      expect(await idAt(lfo.path)).toBe(lfo.id);
      expect(await trackCount()).toBe(before);
    });

    it("refuses a name nothing has, leaving no temp track behind", async () => {
      const before = await trackCount();
      const result = await ctx.client!.callTool({
        name: "ppal-create-device",
        arguments: { deviceName: "NoSuchDevice12345", path: "t0/d+" },
      });

      expect(isToolError(result)).toBe(true);
      expect(getToolErrorMessage(result)).toContain(
        'invalid device "NoSuchDevice12345"',
      );
      expect(await trackCount()).toBe(before);
    });

    it("refuses a name that is only part of a device's name, suggesting that device", async () => {
      const before = await trackCount();
      const result = await ctx.client!.callTool({
        name: "ppal-create-device",
        arguments: { deviceName: "Compress", path: "t0/d+" },
      });

      expect(isToolError(result)).toBe(true);

      const message = getToolErrorMessage(result);

      expect(message).toContain('invalid device "Compress"');
      expect(message).toContain("none loaded");
      expect(message).toContain("Compressor");
      expect(await trackCount()).toBe(before);
    });

    it("loads a native device typed without the space its name has", async () => {
      const created = await createDevice("AutoFilter", "t0/d+");
      const device = parseToolResult<{ type: string }>(
        await ctx.client!.callTool({
          name: "ppal-read-device",
          arguments: { path: created.path },
        }),
      );

      expect(device.type).toContain("Auto Filter");
    });

    // The Set under test already has Producer Pal — that's how these tests
    // reach Live at all. The tool refuses on its own; the remote script's own
    // guard needs a direct request, since the tool never reaches it.
    it("refuses a second Producer Pal device", async () => {
      const before = await trackCount();
      const result = await ctx.client!.callTool({
        name: "ppal-create-device",
        arguments: { deviceName: "Producer_Pal", path: "t0/d+" },
      });

      expect(isToolError(result)).toBe(true);
      expect(getToolErrorMessage(result)).toContain(
        "cannot create the Producer Pal device",
      );
      expect(await trackCount()).toBe(before);
    });

    // The lookup and the load share one deadline, and Live skips any job it
    // hasn't started by it.
    it("remote script skips a /list that expired before Live ran it", async () => {
      const response = await fetch(
        `http://127.0.0.1:${await resolveRemoteScriptPort()}/list?type=plugin&expires_in_ms=0`,
      );
      const body = (await response.json()) as { error?: string };

      expect(response.status).toBe(504);
      expect(body.error).toContain("expired before Live ran it");
    });

    /**
     * How many devices a track holds.
     * @param trackIndex - The track's index
     * @returns Its device count
     */
    async function deviceCount(trackIndex: number): Promise<number> {
      const track = parseToolResult<{ devices?: unknown[] }>(
        await ctx.client!.callTool({
          name: "ppal-read-track",
          arguments: { path: `t${trackIndex}`, include: ["devices"] },
        }),
      );

      return track.devices?.length ?? 0;
    }

    // Too short a Timeout can't finish a load: the call must say so, and leave
    // no temp track or device behind. A new track may already hold devices from
    // the user's default track preset, so compare counts.
    it("under a short Timeout says it ran out of time, leaving nothing behind", async () => {
      const trackIndex = await createTrack("audio");
      const before = await trackCount();
      const devicesBefore = await deviceCount(trackIndex);
      const response = await fetch(
        `${siblingUrl(MCP_URL, "api/tools/ppal-create-device")}?format=json&timeoutMs=1000`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            deviceName: await lfoBrowserPath(),
            path: `t${trackIndex}/d+`,
          }),
        },
      );

      expect(response.status).toBe(200);

      const body = (await response.json()) as {
        isError?: boolean;
        result: unknown;
      };

      expect(body.isError).toBe(true);
      expect(String(body.result)).toMatch(/ran out of time|Timeout setting/);

      await sleep(100);

      expect(await deviceCount(trackIndex)).toBe(devicesBefore);
      expect(await trackCount()).toBe(before);
    });

    it("remote script refuses a second Producer Pal device", async () => {
      const before = await trackCount();
      const response = await fetch(
        `http://127.0.0.1:${await resolveRemoteScriptPort()}/load`,
        {
          method: "POST",
          body: JSON.stringify({ type: "mfl-device", name: "Producer_Pal" }),
        },
      );
      const body = (await response.json()) as { error?: string };

      expect(response.status).toBe(409);
      expect(body.error).toContain("Producer Pal is already in this Live Set");
      expect(await trackCount()).toBe(before);
    });

    describe("loading Producer_Pal.amxd by file path", () => {
      /**
       * POST /load with a file path.
       * @param path - The file's absolute path
       * @returns The HTTP status and error text
       */
      async function loadFile(
        path: string,
      ): Promise<{ status: number; error?: string }> {
        const response = await fetch(
          `http://127.0.0.1:${await resolveRemoteScriptPort()}/load`,
          { method: "POST", body: JSON.stringify({ type: "file", path }) },
        );
        const body = (await response.json()) as { error?: string };

        return { status: response.status, error: body.error };
      }

      /**
       * The installed Producer_Pal.amxd, or skip when this machine has none in
       * its User Library.
       * @param skip - The test's `skip`
       * @returns The file's absolute path
       */
      async function installedDevice(skip: () => never): Promise<string> {
        const ping = await fetch(
          `http://127.0.0.1:${await resolveRemoteScriptPort()}/ping`,
        );
        const { user_library: library } = (await ping.json()) as {
          user_library: string | null;
        };
        const file =
          library == null
            ? null
            : join(
                library,
                "Presets",
                "MIDI Effects",
                "Max MIDI Effect",
                "Producer_Pal.amxd",
              );

        return file != null && existsSync(file) ? file : skip();
      }

      it("finds the device by its .amxd path", async ({ skip }) => {
        const before = await trackCount();
        const { status, error } = await loadFile(await installedDevice(skip));

        // Found, then refused because the Set already has one
        expect(status).toBe(409);
        expect(error).toContain("Producer Pal is already in this Live Set");
        expect(await trackCount()).toBe(before);
      });

      it("does not match the device through another extension", async ({
        skip,
      }) => {
        const before = await trackCount();
        const file = await installedDevice(skip);
        const { status, error } = await loadFile(
          file.replace(/\.amxd$/, ".adv"),
        );

        expect(status).toBe(404);
        expect(error).toContain("holds");
        expect(await trackCount()).toBe(before);
      });
    });
  },
);

// Uses whatever plug-in ppal-library lists in both VST3 and AU with one entry
// each, and skips on a machine with none.
describe.skipIf(!REMOTE_SCRIPT_E2E)(
  "ppal-create-device — a plug-in's format",
  () => {
    requireRemoteScript();

    const ctx = setupMcpTestContext();

    // Finding a plug-in in both formats reads list-plugins.
    skipBeforeLive(ctx, "12.4", LIBRARY_NEEDS);

    let plugin: PluginInFormats | undefined;

    /**
     * Call a tool without parsing its result.
     * @param name - Tool name
     * @param args - Tool args
     * @returns The raw result
     */
    async function callRaw(name: string, args: Record<string, unknown>) {
      return await ctx.client!.callTool({ name, arguments: args });
    }

    /**
     * A plug-in installed in VST3 and AU, once for each, by one vendor.
     * @returns It, or undefined when no plug-in is
     */
    async function findPlugin(): Promise<PluginInFormats | undefined> {
      const { plugins } = parseToolResult<{ plugins: ListedPlugin[] }>(
        await callRaw("ppal-library", { action: "list-plugins", limit: 1000 }),
      );
      const byName = new Map<string, ListedPlugin[]>();

      for (const item of plugins) {
        // No category check: list-plugins has none for an AU.
        if (item.vendor != null) {
          const key = item.name.toLowerCase();

          byName.set(key, [...(byName.get(key) ?? []), item]);
        }
      }

      for (const items of byName.values()) {
        const formats = items.map((item) => item.format);

        if (
          items.length === 2 &&
          formats.includes("VST3") &&
          formats.includes("AU")
        ) {
          return {
            name: items[0]!.name,
            vendors: new Map(items.map((item) => [item.format!, item.vendor!])),
          };
        }
      }

      return undefined;
    }

    /**
     * The browser path that names the plug-in in one format.
     * @param found - The plug-in
     * @param format - VST3 or AU
     * @returns `Plug-Ins/<format>/<vendor>/<name>`
     */
    function pathFor(found: PluginInFormats, format: string): string {
      return `Plug-Ins/${format}/${found.vendors.get(format)}/${found.name}`;
    }

    /**
     * Create a plug-in on a new MIDI track.
     * @param deviceName - A name or a browser path
     * @param hosted - Whether to host it
     * @returns The raw result
     */
    async function create(deviceName: string, hosted: boolean) {
      const track = await createMidiTrack(ctx.client!);

      return await callRaw("ppal-create-device", {
        deviceName,
        path: `t${track}/d+`,
        ...(hosted && { hosted: true }),
      });
    }

    beforeEach(async ({ skip }) => {
      plugin ??= await findPlugin();
      skip(
        plugin == null,
        "no plug-in is installed in both VST3 and AU with one vendor",
      );
    });

    describe.each([
      ["hosted", true],
      ["native", false],
    ])("%s", (_mode, hosted) => {
      it("loads the VST3 for a bare name, and says so", async () => {
        const created = parseToolResult<Created>(
          await create(plugin!.name, hosted),
        );

        expect(created.format).toBe("VST3");
        expect(sameVendor(created.vendor, plugin!.vendors.get("VST3"))).toBe(
          true,
        );
        expect(created.hosted).toBe(hosted ? true : undefined);
      });

      it("loads it for a name that differs only by spaces", async () => {
        const { name } = plugin!;
        const respelled = name.includes(" ")
          ? name.replaceAll(" ", "")
          : `${name.slice(0, 1)} ${name.slice(1)}`;
        const created = parseToolResult<Created>(
          await create(respelled, hosted),
        );

        expect(created.format).toBe("VST3");
        expect(sameVendor(created.vendor, plugin!.vendors.get("VST3"))).toBe(
          true,
        );
      });

      it.each(["VST3", "AU"])("loads the %s a path names", async (format) => {
        const created = parseToolResult<Created>(
          await create(pathFor(plugin!, format), hosted),
        );

        expect(created.format).toBe(format);
        expect(sameVendor(created.vendor, plugin!.vendors.get(format))).toBe(
          true,
        );
        expect(created.hosted).toBe(hosted ? true : undefined);
      });

      it("refuses a vendor folder the plug-in isn't in", async () => {
        const result = await create(
          `Plug-Ins/VST3/No Such Vendor/${plugin!.name}`,
          hosted,
        );

        expect(isToolError(result)).toBe(true);
        expect(getToolErrorMessage(result)).toContain(
          `Live lists it at "${pathFor(plugin!, "VST3")}"`,
        );
      });

      it("refuses a format the plug-in isn't installed in", async () => {
        const result = await create(`Plug-Ins/VST/${plugin!.name}`, hosted);

        expect(isToolError(result)).toBe(true);
        expect(getToolErrorMessage(result)).toMatch(
          hosted
            ? /No VST2 plug-in named /
            : /no plug-in is at that path; Live lists it at /,
        );
      });
    });

    it("refuses a format it doesn't know when hosting", async () => {
      const result = await create(
        `Plug-Ins/CLAP/${plugin!.vendors.get("VST3")}/${plugin!.name}`,
        true,
      );

      expect(isToolError(result)).toBe(true);
      expect(getToolErrorMessage(result)).toContain(
        'Unknown plug-in format "CLAP"',
      );
    });
  },
);

interface CreateDeviceResult {
  id: string;
  path: string;
}

interface ListedPlugin {
  name: string;
  vendor: string | null;
  format: string | null;
}

interface PluginInFormats {
  name: string;
  /** Each format it's installed in, with the vendor folder its path needs */
  vendors: Map<string, string>;
}

interface Created {
  id: string;
  path: string;
  hosted?: boolean;
  format?: string;
  vendor?: string;
}
