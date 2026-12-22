// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

/**
 * E2E test for `ppal-duplicate type:"drum-pad"`.
 *
 * A pad copy exists because a device-level copy can't reliably carry chain
 * state: the trim, pan, sends, and choke group belong to the chain the device
 * sits in. This proves Live's `copy_pad` brings all of it, and that copying onto
 * an occupied pad layers rather than replaces.
 *
 * Run with: npm run e2e:mcp -- ppal-duplicate-drum-pad
 */
import { describe, expect, it } from "vitest";
import {
  getToolErrorMessage,
  isToolError,
  parseToolResult,
  setupMcpTestContext,
  sleep,
} from "../../mcp-test-helpers";
import {
  createTrackWithDrumRack,
  readDrumPad,
} from "./drum-pad-test-helpers.ts";

const ctx = setupMcpTestContext();

interface PadCopyResult {
  id: string;
  path: string;
  detail?: string;
}

describe("ppal-duplicate drum-pad", () => {
  it("copies a pad's chain state and devices to an empty pad", async () => {
    const { rackPath } = await createTrackWithDrumRack(ctx.client!);

    // Mark the source chain so the copy is identifiable by more than position.
    await ctx.client!.callTool({
      name: "ppal-update-device",
      arguments: {
        path: `${rackPath}/pC1/c0`,
        name: "KickSource",
        pan: -0.4,
        chokeGroup: 2,
      },
    });

    await sleep(150);

    const sourceId = (await readDrumPad(ctx.client!, `${rackPath}/pC1`)).id;

    const copied = parseToolResult<{ id: string; path: string }>(
      await ctx.client!.callTool({
        name: "ppal-duplicate",
        arguments: {
          type: "drum-pad",
          id: sourceId,
          toPath: `${rackPath}/pE1`,
        },
      }),
    );

    expect(copied.path).toBe(`${rackPath}/pE1`);

    await sleep(150);

    const pad = await readDrumPad(ctx.client!, `${rackPath}/pE1`);
    const chain = pad.chains?.[0];

    expect(pad.id).toBe(copied.id);
    expect(chain?.name).toBe("KickSource");
    expect(chain?.pan).toBeCloseTo(-0.4, 2);
    expect(chain?.chokeGroup).toBe(2);
    expect(chain?.devices).toHaveLength(1);

    // The source is untouched — this is a copy, not a move.
    const source = await readDrumPad(ctx.client!, `${rackPath}/pC1`);

    expect(source.chains).toHaveLength(1);
    expect(source.chains?.[0]?.name).toBe("KickSource");
  });

  it("layers onto an occupied pad instead of replacing it", async () => {
    const { rackPath } = await createTrackWithDrumRack(ctx.client!);

    await ctx.client!.callTool({
      name: "ppal-update-device",
      arguments: { path: `${rackPath}/pD1/c0`, name: "Resident" },
    });

    await sleep(150);

    const sourceId = (await readDrumPad(ctx.client!, `${rackPath}/pC1`)).id;

    const copied = parseToolResult<PadCopyResult>(
      await ctx.client!.callTool({
        name: "ppal-duplicate",
        arguments: {
          type: "drum-pad",
          id: sourceId,
          toPath: `${rackPath}/pD1`,
          name: "Layered",
        },
      }),
    );

    // The entry names both layers, and which one is the copy's.
    expect(copied.path).toBe(`${rackPath}/pD1`);
    expect(copied.detail).toBe(
      "layered onto the pad, which now holds 2 layers: " +
        `${rackPath}/pD1/c0 (this copy), ${rackPath}/pD1/c1`,
    );

    await sleep(150);

    // D1 already had its own chain, so it now plays both.
    const pad = await readDrumPad(ctx.client!, `${rackPath}/pD1`);

    expect(pad.chains).toHaveLength(2);

    // read-device numbers a pad's chains the way its `/cN` paths resolve — the
    // rack's order, where a copied-on layer comes first. Naming only the new
    // chain relies on picking the right one out of that list: if it picked
    // wrong, the resident chain would be the one renamed.
    expect(pad.chains?.map((c) => c.name)).toStrictEqual([
      "Layered",
      "Resident",
    ]);
  });

  it("layers two sources onto one pad and names the layers", async () => {
    const { rackPath } = await createTrackWithDrumRack(ctx.client!);

    const entries = parseToolResult<PadCopyResult[]>(
      await ctx.client!.callTool({
        name: "ppal-duplicate",
        arguments: {
          type: "drum-pad",
          path: `${rackPath}/pC1,${rackPath}/pD1`,
          toPath: `${rackPath}/pE1,${rackPath}/pE1`,
          name: "First,Second",
        },
      }),
    );

    await sleep(150);

    const pad = await readDrumPad(ctx.client!, `${rackPath}/pE1`);

    expect(pad.chains?.map((c) => c.name).toSorted()).toStrictEqual([
      "First",
      "Second",
    ]);

    // The pad was empty for the first copy; the second landed on the first.
    const second = pad.chains?.findIndex((c) => c.name === "Second");
    const layers = [0, 1].map(
      (index) =>
        `${rackPath}/pE1/c${index}${index === second ? " (this copy)" : ""}`,
    );

    expect(entries).toStrictEqual([
      { id: pad.id, path: `${rackPath}/pE1` },
      {
        id: pad.id,
        path: `${rackPath}/pE1`,
        detail: `layered onto the pad, which now holds 2 layers: ${layers.join(", ")}`,
      },
    ]);
  });

  it("copies from a source path, no id lookup needed", async () => {
    // The pad slots are fixed, so a path names the source as unambiguously as
    // an id — and saves the read-device call that would find the id.
    const { rackPath } = await createTrackWithDrumRack(ctx.client!);

    const copied = parseToolResult<{ path: string }>(
      await ctx.client!.callTool({
        name: "ppal-duplicate",
        arguments: {
          type: "drum-pad",
          path: `${rackPath}/pC1`,
          toPath: `${rackPath}/pE1`,
          name: "FromPath",
        },
      }),
    );

    expect(copied.path).toBe(`${rackPath}/pE1`);

    await sleep(150);

    const pad = await readDrumPad(ctx.client!, `${rackPath}/pE1`);

    expect(pad.chains?.[0]?.name).toBe("FromPath");
  });

  it("copies to several pads in one call and names each copy", async () => {
    const { rackPath } = await createTrackWithDrumRack(ctx.client!);

    const sourceId = (await readDrumPad(ctx.client!, `${rackPath}/pC1`)).id;

    const results = parseToolResult<{ path: string }[]>(
      await ctx.client!.callTool({
        name: "ppal-duplicate",
        arguments: {
          type: "drum-pad",
          id: sourceId,
          toPath: `${rackPath}/pE1,${rackPath}/pF1`,
          name: "KickA,KickB",
        },
      }),
    );

    expect(results.map((r) => r.path)).toStrictEqual([
      `${rackPath}/pE1`,
      `${rackPath}/pF1`,
    ]);

    await sleep(150);

    expect(
      (await readDrumPad(ctx.client!, `${rackPath}/pE1`)).chains?.[0]?.name,
    ).toBe("KickA");
    expect(
      (await readDrumPad(ctx.client!, `${rackPath}/pF1`)).chains?.[0]?.name,
    ).toBe("KickB");
  });

  // One destination and no copy: the reason comes back as an error rather than
  // an empty array the caller has to notice is empty.
  it("refuses an empty source pad", async () => {
    const { rackPath } = await createTrackWithDrumRack(ctx.client!);

    const emptyId = (await readDrumPad(ctx.client!, `${rackPath}/pA1`)).id;

    const result = await ctx.client!.callTool({
      name: "ppal-duplicate",
      arguments: {
        type: "drum-pad",
        id: emptyId,
        toPath: `${rackPath}/pE1`,
      },
    });

    expect(isToolError(result)).toBe(true);
    expect(getToolErrorMessage(result)).toContain("is empty");

    await sleep(150);

    expect(
      (await readDrumPad(ctx.client!, `${rackPath}/pE1`)).chains ?? [],
    ).toHaveLength(0);
  });

  // Two destinations named, two entries back: the bad one keeps its slot so the
  // caller can pair the entries against the toPath they sent.
  it("keeps a refused destination's slot beside the copy that landed", async () => {
    const { rackPath } = await createTrackWithDrumRack(ctx.client!);

    const sourceId = (await readDrumPad(ctx.client!, `${rackPath}/pC1`)).id;

    const entries = parseToolResult<
      { path?: string; ok?: boolean; detail?: string }[]
    >(
      await ctx.client!.callTool({
        name: "ppal-duplicate",
        arguments: {
          type: "drum-pad",
          id: sourceId,
          // A pad can't be copied onto itself, so the first destination lands
          // nothing and the second one still gets its copy.
          toPath: `${rackPath}/pC1,${rackPath}/pE1`,
        },
      }),
    );

    expect(entries).toHaveLength(2);
    expect(entries[0]).toStrictEqual({
      path: `${rackPath}/pC1`,
      ok: false,
      detail: expect.stringContaining("can't be copied onto itself"),
    });
    expect(entries[1]?.path).toBe(`${rackPath}/pE1`);

    await sleep(150);

    expect(
      (await readDrumPad(ctx.client!, `${rackPath}/pE1`)).chains ?? [],
    ).toHaveLength(1);
  });
});
