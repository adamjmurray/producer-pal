// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

/**
 * E2E test for `ppal-update-device` on a bare drum pad path.
 *
 * A pad path used to write to the pad's first chain only, so on a layered pad —
 * several chains sharing one in_note — the other layers were silently left
 * behind. Pad-wide properties now reach every layer; the per-layer mixer
 * settings are skipped with a warning naming the layer paths, because one
 * absolute value written to every layer flattens the balance between them.
 *
 * A layer path is the other half: re-pointing one chain's in_note splits a
 * stacked pad apart, and merges it back onto another pad.
 *
 * Run with: npm run e2e:mcp -- ppal-update-device-layered-pad
 */
import { describe, expect, it } from "vitest";
import {
  createTestDeviceAt,
  getToolErrorMessage,
  parseToolResult,
  parseToolResultWithWarnings,
  setupMcpTestContext,
  sleep,
} from "../../../mcp-test-helpers";
import {
  createLayeredPad,
  createTrackWithDrumRack,
  readDrumPad,
} from "../drum-pad-test-helpers.ts";

const ctx = setupMcpTestContext();

interface PadUpdateResult {
  id?: string;
  path?: string;
  chainIds?: string[];
  detail?: string;
}

/**
 * Find the rack-relative path of a chain on a rack of at most three chains.
 * @param rackPath - Path to the Drum Rack
 * @param chainId - The chain's id
 * @returns The chain's path, e.g. "t3/d0/c2"
 */
async function rackRelativeChain(
  rackPath: string,
  chainId: string | undefined,
): Promise<string> {
  for (const index of [0, 1, 2]) {
    const path = `${rackPath}/c${index}`;
    // Reading by this spelling warns, which is not what's under test.
    const { data } = parseToolResultWithWarnings<{ id?: string }>(
      await ctx.client!.callTool({
        name: "ppal-read-device",
        arguments: { path },
      }),
    );

    if (chainId != null && data.id === chainId) {
      return path;
    }
  }

  throw new Error(`no chain ${chainId} on ${rackPath}`);
}

describe("ppal-update-device layered drum pad", () => {
  // By id as well as by path: read-device reports drumPads[].id, so the id has
  // to reach the same whole-pad update the pad's own path does.
  it.each(["path", "id"])(
    "broadcasts the pad-wide properties to every layer, by %s",
    async (addressedBy) => {
      const { rackPath, padId } = await createLayeredPad(ctx.client!);
      const target =
        addressedBy === "id" ? { id: padId } : { path: `${rackPath}/pD1` };

      const result = parseToolResult<PadUpdateResult>(
        await ctx.client!.callTool({
          name: "ppal-update-device",
          arguments: { ...target, chokeGroup: 4, mappedPitch: "C3" },
        }),
      );

      expect(result.id).toBe(padId);
      expect(result.chainIds).toHaveLength(2);

      await sleep(200);

      const pad = await readDrumPad(ctx.client!, `${rackPath}/pD1`);

      expect(pad.chains?.map((c) => c.chokeGroup)).toStrictEqual([4, 4]);
      expect(pad.chains?.map((c) => c.mappedPitch)).toStrictEqual(["C3", "C3"]);
    },
  );

  // The pad path moves the whole pad; the id used to warn "cannot move DrumPad"
  // and report success anyway.
  it("moves the whole pad through the DrumPad id", async () => {
    const { rackPath, padId } = await createLayeredPad(ctx.client!);

    const result = parseToolResult<PadUpdateResult>(
      await ctx.client!.callTool({
        name: "ppal-update-device",
        arguments: { id: padId, toPath: `${rackPath}/pF1` },
      }),
    );

    await sleep(200);

    const landed = await readDrumPad(ctx.client!, `${rackPath}/pF1`);

    expect(landed.chains).toHaveLength(2);
    // The entry names the pad the chains landed on, not the one they left.
    expect(landed.id).not.toBe(padId);
    expect(result).toStrictEqual({
      id: landed.id,
      path: `${rackPath}/pF1`,
      chainIds: landed.chains?.map((c) => c.id),
    });
    expect(
      (await readDrumPad(ctx.client!, `${rackPath}/pD1`)).chains ?? [],
    ).toHaveLength(0);
  });

  it("names each pad of a swap by the chains it now holds", async () => {
    const { rackPath } = await createTrackWithDrumRack(ctx.client!);
    const kick = await readDrumPad(ctx.client!, `${rackPath}/pC1`);
    const snare = await readDrumPad(ctx.client!, `${rackPath}/pD1`);

    const result = parseToolResult<PadUpdateResult[]>(
      await ctx.client!.callTool({
        name: "ppal-update-device",
        arguments: {
          path: `${rackPath}/pC1,${rackPath}/pD1`,
          toPath: `${rackPath}/pD1,${rackPath}/pC1`,
        },
      }),
    );

    expect(result).toStrictEqual([
      {
        id: snare.id,
        path: `${rackPath}/pD1`,
        chainIds: kick.chains?.map((c) => c.id),
      },
      {
        id: kick.id,
        path: `${rackPath}/pC1`,
        chainIds: snare.chains?.map((c) => c.id),
      },
    ]);

    await sleep(200);

    expect(
      (await readDrumPad(ctx.client!, `${rackPath}/pD1`)).chains?.[0]?.id,
    ).toBe(kick.chains?.[0]?.id);
  });

  // A Drum Rack in a drum pad has no DrumPad objects, so its pads have no id.
  // Named here by the rack-relative spelling; the entry uses the pad one.
  it("names a nested rack's pad by the path its chains landed on", async () => {
    const { rackPath } = await createTrackWithDrumRack(ctx.client!);
    const nested = await createTestDeviceAt(
      ctx.client!,
      "Drum Rack",
      `${rackPath}/pE1`,
    );
    const slot = nested.slice(nested.lastIndexOf("/") + 1);
    const chainId = (await readDrumPad(ctx.client!, `${rackPath}/pE1`))
      .chains?.[0]?.id;
    const spelled = `${await rackRelativeChain(rackPath, chainId)}/${slot}`;

    await ctx.client!.callTool({
      name: "ppal-create-device",
      arguments: { deviceName: "Operator", path: `${nested}/pC1` },
    });

    await sleep(150);

    // That spelling warns, which other suites cover.
    const { data } = parseToolResultWithWarnings<PadUpdateResult>(
      await ctx.client!.callTool({
        name: "ppal-update-device",
        arguments: { path: `${spelled}/pC1`, toPath: `${spelled}/pD1` },
      }),
    );

    expect(data).toStrictEqual({
      path: `${rackPath}/pE1/c0/${slot}/pD1`,
      chainIds: [expect.any(String)],
    });
  });

  it("reaches every layer of a nested rack's pad by the path a move returns", async () => {
    const { rackPath } = await createTrackWithDrumRack(ctx.client!);
    const nested = await createTestDeviceAt(
      ctx.client!,
      "Drum Rack",
      `${rackPath}/pE1`,
    );
    const slot = nested.slice(nested.lastIndexOf("/") + 1);
    const spelled = `${rackPath}/pE1/c0/${slot}`;

    await createTestDeviceAt(ctx.client!, "Operator", `${spelled}/pC1`);
    // Not `c+`: create-device refuses that on a nested rack's pad.
    await createTestDeviceAt(ctx.client!, "Operator", `${spelled}/pC1/c1`);
    await sleep(150);

    const layers = (
      await readDrumPad(ctx.client!, `${spelled}/pC1`)
    ).chains?.map((c) => c.id);

    expect(layers).toHaveLength(2);

    let path = `${spelled}/pC1`;

    // The second move starts from the path the first one returned.
    for (const note of ["D1", "F1"]) {
      const result = parseToolResult<PadUpdateResult>(
        await ctx.client!.callTool({
          name: "ppal-update-device",
          arguments: { path, toPath: `${spelled}/p${note}` },
        }),
      );

      expect(result).toStrictEqual({
        path: `${spelled}/p${note}`,
        chainIds: layers,
      });
      path = result.path as string;
      await sleep(200);
    }

    const written = parseToolResult<PadUpdateResult>(
      await ctx.client!.callTool({
        name: "ppal-update-device",
        arguments: { path, chokeGroup: 4 },
      }),
    );

    expect(written).toStrictEqual({ path, chainIds: layers });
    await sleep(200);

    const pad = await readDrumPad(ctx.client!, path);

    expect(pad.chains?.map((c) => c.id)).toStrictEqual(layers);
    expect(pad.chains?.map((c) => c.chokeGroup)).toStrictEqual([4, 4]);

    // Where a chain is wanted the same path leaves a choice open, so it is
    // refused and no layer is taken.
    const asChain = await ctx.client!.callTool({
      name: "ppal-delete",
      arguments: { type: "chain", path },
    });

    expect(getToolErrorMessage(asChain)).toContain(
      `names a drum pad holding 2 layers; name one: "${path}/c0", "${path}/c1"`,
    );
  });

  it("mutes the whole pad through the DrumPad object", async () => {
    const { rackPath, padId } = await createLayeredPad(ctx.client!);

    const result = parseToolResult<PadUpdateResult>(
      await ctx.client!.callTool({
        name: "ppal-update-device",
        arguments: { path: `${rackPath}/pD1`, mute: true },
      }),
    );

    // Only the pad was written to, so no chains are reported.
    expect(result).toStrictEqual({ id: padId, path: `${rackPath}/pD1` });

    await sleep(200);

    const pad = await readDrumPad(ctx.client!, `${rackPath}/pD1`);

    // Live broadcasts a pad's mute down to its chains.
    expect(pad.state).toBe("muted");
    expect(pad.chains?.map((c) => c.state)).toStrictEqual(["muted", "muted"]);
  });

  it("skips the per-layer settings and names the layer paths", async () => {
    const { rackPath } = await createLayeredPad(ctx.client!);

    const before = await readDrumPad(ctx.client!, `${rackPath}/pD1`);

    const result = await ctx.client!.callTool({
      name: "ppal-update-device",
      arguments: { path: `${rackPath}/pD1`, gainDb: -6, name: "Both" },
    });

    // The warning is the retry: it hands back the exact paths to reissue on.
    expect(JSON.stringify(result)).toContain(
      `${rackPath}/pD1/c0, ${rackPath}/pD1/c1`,
    );

    await sleep(200);

    const after = await readDrumPad(ctx.client!, `${rackPath}/pD1`);

    expect(after.chains?.map((c) => c.gainDb)).toStrictEqual(
      before.chains?.map((c) => c.gainDb),
    );
    expect(after.chains?.map((c) => c.name)).toStrictEqual(
      before.chains?.map((c) => c.name),
    );
  });

  it("still applies the per-layer settings to a single-layer pad", async () => {
    const { rackPath } = await createTrackWithDrumRack(ctx.client!);

    const result = parseToolResult<PadUpdateResult>(
      await ctx.client!.callTool({
        name: "ppal-update-device",
        arguments: { path: `${rackPath}/pC1`, gainDb: -6, name: "Kick" },
      }),
    );

    expect(result.chainIds).toHaveLength(1);

    await sleep(200);

    const chain = (await readDrumPad(ctx.client!, `${rackPath}/pC1`))
      .chains?.[0];

    expect(chain?.gainDb).toBe(-6);
    expect(chain?.name).toBe("Kick");
  });

  // The split: re-pointing one layer's in_note is the only way to take a
  // stacked pad back apart. The pad path moves every layer, so this is what a
  // layer path is for.
  it("splits a layered pad by moving one layer to an empty pad", async () => {
    const { rackPath } = await createLayeredPad(ctx.client!);

    const before = await readDrumPad(ctx.client!, `${rackPath}/pD1`);
    const movedName = before.chains?.[1]?.name;

    await ctx.client!.callTool({
      name: "ppal-update-device",
      arguments: { path: `${rackPath}/pD1/c1`, toPath: `${rackPath}/pF1` },
    });

    await sleep(200);

    const source = await readDrumPad(ctx.client!, `${rackPath}/pD1`);
    const destination = await readDrumPad(ctx.client!, `${rackPath}/pF1`);

    expect(source.chains).toHaveLength(1);
    expect(destination.chains).toHaveLength(1);
    expect(destination.chains?.[0]?.name).toBe(movedName);
  });

  // The merge, and the other half of the same primitive: Live layers rather
  // than replaces, so the entry is the only thing telling a caller the
  // destination's own chain is still there.
  it("merges one layer onto an occupied pad, and says that it layers", async () => {
    const { rackPath } = await createTrackWithDrumRack(ctx.client!);

    const result = parseToolResult<PadUpdateResult>(
      await ctx.client!.callTool({
        name: "ppal-update-device",
        arguments: { path: `${rackPath}/pC1/c0`, toPath: `${rackPath}/pD1` },
      }),
    );

    expect(result.path).toMatch(new RegExp(String.raw`^${rackPath}/pD1/c\d$`));
    expect(result.detail).toContain(
      "layered onto the pad, which now holds 2 layers: ",
    );
    expect(result.detail).toContain(`${result.path} (this move)`);

    await sleep(200);

    expect(
      (await readDrumPad(ctx.client!, `${rackPath}/pD1`)).chains,
    ).toHaveLength(2);
    expect(
      (await readDrumPad(ctx.client!, `${rackPath}/pC1`)).chains ?? [],
    ).toHaveLength(0);
  });
});
