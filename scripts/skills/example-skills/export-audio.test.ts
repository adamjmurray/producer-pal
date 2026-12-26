// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { spawn, spawnSync } from "node:child_process";
import { createServer } from "node:http";
import { type AddressInfo } from "node:net";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const SCRIPT = fileURLToPath(
  new URL(
    "../../../examples/skills/ableton-export-audio/export-audio.mjs",
    import.meta.url,
  ),
);

describe("export-audio", () => {
  it.skipIf(process.platform !== "linux")(
    "stops with a clear error on Linux, before touching Live",
    () => {
      const run = spawnSync(
        process.execPath,
        [SCRIPT, "--track", "Bass", "--session", "0"],
        { encoding: "utf8" },
      );

      expect(run.status).toBe(1);
      expect(run.stderr).toContain("Error: macOS and Windows only");
    },
  );

  // Linux stops earlier, on the platform check.
  it.skipIf(process.platform === "linux")(
    "refuses a --session run while a temp track exists, before changing the Set",
    async () => {
      const asked: string[] = [];
      const server = createServer((req, res) => {
        asked.push(req.url ?? "");
        req.resume();
        res.setHeader("content-type", "application/json");
        res.end(
          JSON.stringify({
            result: {
              tracks: [
                { id: "1", name: "Bass" },
                { id: "2", name: "PPAL-RENDER-TEMP-a1b2c3" },
              ],
            },
            isError: false,
          }),
        );
      });

      await new Promise<void>((resolve) => server.listen(0, resolve));

      const { port } = server.address() as AddressInfo;
      const run = spawn(
        process.execPath,
        [SCRIPT, "--track", "Bass", "--session", "0"],
        { env: { ...process.env, PPAL_PORT: String(port) } },
      );
      let stderr = "";

      run.stderr.on("data", (chunk: Buffer) => (stderr += chunk.toString()));

      const status = await new Promise((resolve) => run.on("close", resolve));

      server.close();

      expect(status).toBe(1);
      expect(stderr).toContain(
        'Another run may be using "PPAL-RENDER-TEMP-a1b2c3": wait for it to finish.',
      );
      expect(asked).toStrictEqual(["/api/tools/ppal-read-live-set"]);
    },
  );

  it("still prints its help anywhere", () => {
    const run = spawnSync(process.execPath, [SCRIPT, "--help"], {
      encoding: "utf8",
    });

    expect(run.status).toBe(0);
    expect(run.stdout).toContain("Usage: node export-audio.mjs");
  });
});
