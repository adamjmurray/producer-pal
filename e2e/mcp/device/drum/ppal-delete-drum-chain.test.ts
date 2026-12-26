// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

/**
 * E2E test for `ppal-delete type="chain"`.
 *
 * Live exposes no chain delete, so this parks the chain on a pad nothing else
 * uses and clears that pad. Layering a pad used to be a one-way door — the only
 * exit was deleting the whole pad — so the case that matters is removing one
 * layer and leaving the rest playing.
 *
 * Run with: npm run e2e:mcp -- ppal-delete-drum-chain
 */
import { describe, expect, it } from "vitest";
import {
  getToolErrorMessage,
  getToolWarnings,
  isToolError,
  parseToolResult,
  setupMcpTestContext,
  sleep,
} from "../../mcp-test-helpers";
import {
  createLayeredPad,
  createTrackWithDrumRack,
  readDrumPad,
} from "./drum-pad-test-helpers.ts";

const ctx = setupMcpTestContext();

interface DeleteResult {
  id: string;
  type: string;
  ok?: false;
  detail?: string;
}

interface DeletePathResult {
  id: string;
  deletedPath?: string;
}

describe("ppal-delete drum rack chain", () => {
  it("removes one layer and leaves the rest of the pad", async () => {
    const { rackPath } = await createLayeredPad(ctx.client!);
    const before = await readDrumPad(ctx.client!, `${rackPath}/pD1`);

    const result = parseToolResult<DeleteResult>(
      await ctx.client!.callTool({
        name: "ppal-delete",
        arguments: { type: "chain", path: `${rackPath}/pD1/c0` },
      }),
    );

    expect(result.ok).toBeUndefined();

    await sleep(200);

    const after = await readDrumPad(ctx.client!, `${rackPath}/pD1`);

    // The surviving layer is the one that was second, still on D1.
    expect(after.chains).toHaveLength(1);
    expect(after.chains?.[0]?.name).toBe(before.chains?.[1]?.name);
    expect(after.pitch).toBe("D1");
  });

  // Deleting the first layer shifts the second down to c0, but a deleted
  // object's path is its address from before the call.
  it("names two chains of one pad by their addresses from before the call", async () => {
    const { rackPath } = await createLayeredPad(ctx.client!);
    const chains = (await readDrumPad(ctx.client!, `${rackPath}/pD1`)).chains;
    const ids = (chains ?? []).map((chain) => chain.id);

    expect(ids).toHaveLength(2);

    const result = parseToolResult<DeletePathResult[]>(
      await ctx.client!.callTool({
        name: "ppal-delete",
        arguments: { type: "chain", id: ids.join(",") },
      }),
    );

    expect(result).toStrictEqual([
      { id: ids[0], deletedPath: `${rackPath}/pD1/c0` },
      { id: ids[1], deletedPath: `${rackPath}/pD1/c1` },
    ]);
  });

  // A bare pad path names the pad's only layer.
  it("removes the last chain, emptying the pad", async () => {
    const { rackPath } = await createTrackWithDrumRack(ctx.client!);

    const result = parseToolResult<DeleteResult>(
      await ctx.client!.callTool({
        name: "ppal-delete",
        arguments: { type: "chain", path: `${rackPath}/pC1` },
      }),
    );

    expect(result.ok).toBeUndefined();

    await sleep(200);

    // An empty pad has no chains to route to, so the path no longer resolves.
    const rack = parseToolResult<{ drumPads?: { pitch: string }[] }>(
      await ctx.client!.callTool({
        name: "ppal-read-device",
        arguments: { path: rackPath, include: ["drum-pads"] },
      }),
    );

    expect(rack.drumPads?.map((p) => p.pitch)).not.toContain("C1");
  });

  it("refuses a bare pad path on a stacked pad, listing the layers", async () => {
    const { rackPath } = await createLayeredPad(ctx.client!);

    // The only target named, so the reason is the error rather than an entry.
    const result = await ctx.client!.callTool({
      name: "ppal-delete",
      arguments: { type: "chain", path: `${rackPath}/pD1` },
    });

    expect(isToolError(result)).toBe(true);
    expect(getToolErrorMessage(result)).toContain(
      `names a drum pad holding 2 layers; name one: "${rackPath}/pD1/c0", "${rackPath}/pD1/c1"`,
    );
    expect(getToolWarnings(result)).toStrictEqual([]);

    await sleep(200);

    expect(
      (await readDrumPad(ctx.client!, `${rackPath}/pD1`)).chains,
    ).toHaveLength(2);
  });

  it("refuses a chain of an Instrument Rack", async () => {
    const { rackPath } = await createTrackWithDrumRack(ctx.client!);

    // Wrap the Drum Rack so there is an Instrument Rack chain to aim at.
    await ctx.client!.callTool({
      name: "ppal-update-device",
      arguments: { path: rackPath, wrapInRack: true },
    });

    await sleep(200);

    const result = await ctx.client!.callTool({
      name: "ppal-delete",
      arguments: { type: "chain", path: `${rackPath}/c0` },
    });

    expect(isToolError(result)).toBe(true);
    expect(getToolErrorMessage(result)).toContain("is not on a drum pad");
    expect(getToolWarnings(result)).toStrictEqual([]);

    await sleep(200);

    // The wrapped Drum Rack is still in there.
    expect(
      (await readDrumPad(ctx.client!, `${rackPath}/c0/d0/pC1`)).chains,
    ).toHaveLength(1);
  });
});
